// PS2 素材のコマ割り。数値は docs/ps2/02_MOTION_REVIEW.md の 4 章を正とする。
// キャラクターの状態からクリップを選び、時間・進んだ距離・技の判定に合わせてコマを決める。
import type { CellSet } from '../../assets/manifest';
import { ps2Frames } from '../../engine/sprites';
import { AWAKEN, HEAL_MOTION } from '../config';
import type { Boss } from '../entities/boss';
import type { Enemy, Foe } from '../entities/enemy';
import type { Player } from '../entities/player';
import type { Move } from '../types';
import type { Look } from './looks';

export type Clip =
  /** 待機・突進: hold フレームごとに替えて繰り返す */
  | { kind: 'loop'; frames: string[]; hold: number }
  /** 歩き・ダッシュ: length 進むと一巡する */
  | { kind: 'stride'; frames: string[]; length: number }
  /**
   * 打撃: 発生・持続・硬直の前半（split の割合）・残り。
   * lead があれば、発生に最初の lead 枚、持続に次の 1 枚、硬直に残りを均等に割り当てる
   */
  | { kind: 'attack'; frames: string[]; split: number; lead?: number }
  /** 投げ・起き上がり: 最後のコマで止まる */
  | { kind: 'once'; frames: string[]; holds: number[] };

export type Timing = Pick<Move, 'startup' | 'active' | 'recovery'>;
export interface ClipTime {
  t?: number;
  odo?: number;
  move?: Timing;
}

const seq = (name: string, count: number, from = 1): string[] =>
  Array.from({ length: count }, (_, i) => `${name}${from + i}`);
const loop = (name: string, count: number, hold: number): Clip => ({ kind: 'loop', frames: seq(name, count), hold });
const stride = (name: string, count: number, length: number): Clip => ({ kind: 'stride', frames: seq(name, count), length }); // prettier-ignore
const attack = (name: string, count = 4, split = 0.4): Clip => ({ kind: 'attack', frames: seq(name, count), split });
const once = (name: string, ...holds: number[]): Clip => ({ kind: 'once', frames: seq(name, holds.length), holds });
const still = (frame: string): Clip => ({ kind: 'once', frames: [frame], holds: [1] });

/** 体が浮く技の、[跳び始め, 着地, 高さ]。影は地面に残し、絵だけを持ち上げる */
const RISES: Record<string, [from: number, to: number, height: number]> = {
  shoryuken: [5, 32, 26],
  ultFinish: [4, 22, 34],
  // ナイフ使いの飛び退き
  retreat: [5, 17, 9],
};
export function riseOf(name: string, t: number): number {
  const rise = RISES[name];
  if (!rise) return 0;
  const k = (t - rise[0]) / (rise[1] - rise[0]);
  return k > 0 && k < 1 ? -4 * k * (1 - k) * rise[2] : 0;
}

const HERO: Record<string, Clip> = {
  idle: loop('idle', 4, 14),
  walk: stride('walk', 8, 62),
  dash: stride('dash', 8, 84),
  dashAtk: attack('dashAtk', 3, 1),
  jump: once('jump', 2, 1, 1, 1),
  land: still('land1'),
  tatsumaki: loop('tatsumaki', 8, 1.5),
  grab: still('grab1'),
  knee: once('knee', 4, 8),
  throw: once('throw', 3, 4, 4, 5),
  pickup: still('pickup1'),
  hurtHigh: once('hurtHigh', 6, 10),
  hurtLow: once('hurtLow', 6, 10),
  air: once('air', 1, 1),
  // 絵は down1 が倒れた姿、down2 が反動で浮いた姿
  down: { kind: 'once', frames: ['down2', 'down1'], holds: [4, 1] },
  getup: once('getup', 6, 6, 5, 5),
  rise: attack('rise', 4, 0.5),
  omniCharge: once('omniCharge', 4, 4),
  omniRush: loop('omniRush', 4, 3),
  omniFinish: attack('omniFinish', 2),
  eatNikuman: once('eatNikuman', 5, 6, 6),
  eatRamen: once('eatRamen', 5, 6, 6),
  healed: once('healed', 5, 5),
  pipeIdle: still('pipeIdle1'),
  pipeWalk: stride('pipeWalk', 4, 62),
  pipeSwing: attack('pipeSwing', 3, 1),
  bokkenIdle: still('bokkenIdle1'),
  bokkenWalk: stride('bokkenWalk', 4, 62),
  bokkenSwing: attack('bokkenSwing', 3, 1),
  victory: once('victory', 10, 8, 6, 1),
  // 見切り（docs/ps2/03_SPEC.md 5.1）で使う
  dodge: once('dodge', 3, 5, 5, 5),
  counter: once('counter', 4, 5, 8, 8),
};

/** 敵とボスに共通。step は一巡で進む距離、idle は待機 1 枚の長さ */
const foe = (step: number, idle = 14): Record<string, Clip> => ({
  idle: loop('idle', 4, idle),
  walk: stride('walk', 8, step),
  hurtHigh: still('hurtHigh1'),
  hurtLow: still('hurtLow1'),
  grabbed: still('grabbed1'),
  air: once('air', 1, 1),
  down: still('down1'),
  getup: once('getup', 12, 10),
});
const boss = (idle?: number): Record<string, Clip> => ({
  ...foe(56, idle),
  kick: attack('kick'),
  swing: attack('swing'),
  slam: attack('slam'),
  chargeReady: still('chargeReady1'),
  charge: { kind: 'loop', frames: ['charge1', 'charge2', 'charge3', 'charge2'], hold: 4 },
  guard: once('guard', 1, 1),
  backstep: once('backstep', 1, 1),
});
/** 90 度ずつ回る。右向きから始まり、裏返しはしない */
const SPIN = loop('spin', 4, 3);

export const CLIPS: Record<CellSet, Record<string, Clip>> = {
  player: {
    ...HERO,
    jab: attack('jab'),
    straight: attack('straight'),
    highKick: attack('highKick'),
    upper: attack('upper'),
    // 構え・背中を向ける・膝を上げる → 蹴り → 足を下ろして構えに戻る
    backKick: { kind: 'attack', frames: seq('backKick', 8), split: 0, lead: 3 },
  },
  awaken: {
    ...HERO,
    // 立ち技・空中技・必殺技は、炎の技の絵（L01〜L06）を使う
    transform: once('transform', ...Array<number>(8).fill(AWAKEN.transform / 8)),
    firePunch: attack('firePunch'),
    fireHigh: attack('fireHigh'),
    fireBack: { kind: 'attack', frames: seq('fireBack', 8), split: 0, lead: 3 },
    shoryuken: once('shoryuken', 4, 3, 5, 7, 7, 6, 5, 4),
    tatsumaki: loop('fireSpin', 8, 1.5),
    // 前の 2 枚は構えのまま力をためる
    omniCharge: once('ultCharge', 6, 8),
    omniRush: loop('ultRush', 6, 3),
    omniFinish: once('ultFinish', 4, 6, 6, 6, 10, 8, 10, 8),
  },
  grunt: { ...foe(46), jab: attack('jab'), hook: attack('hook'), kick: attack('kick') },
  knife: {
    ...foe(46),
    stab: attack('stab'),
    slash: attack('slash'),
    // retreat1・3 はナイフが描かれていないので、しゃがんだ構えは stab1 を使う
    retreat: { kind: 'once', frames: ['stab1', 'retreat2', 'stab1', 'retreat4'], holds: [6, 10, 6, 6] },
  },
  heavy: {
    ...foe(44, 18),
    hook: attack('hook'),
    kick: attack('kick'),
    rage: once('rage', 8, 8, 7, 7),
    // getup2 は体が細く描かれているので、低い構えの kick3 を使う
    getup: { kind: 'once', frames: ['getup1', 'kick3'], holds: [12, 10] },
  },
  speed: { ...foe(70), jab: attack('jab'), leap: attack('leap'), evade: once('evade', 3, 5, 5, 3) },
  bancho: { ...boss(), taunt: loop('taunt', 4, 12), rage: once('rage', 8, 8, 7, 7) },
  yojimbo: { ...boss(), taunt: loop('taunt', 2, 25), spin: SPIN, rage: once('rage', 15, 15) },
  sosui: {
    ...boss(18),
    taunt: loop('taunt', 2, 25),
    spin: SPIN,
    quake: attack('quake', 2),
    // 後半戦と第 2 形態の演出（同 5.3）で使う
    form: once('form', 7, 7, 7, 7, 7, 7, 7, 7),
  },
};

/** 起き上がりの絵のうち、倒れている時間の終わりに見せる長さ */
const RISE_EARLY = 12;
/** 上下の速さがこれより小さい間を、ジャンプの頂点とみなす */
const APEX = 1;

const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** クリップの中で、今見せるコマの番号（0 から） */
export function frameIndex(clip: Clip, { t = 0, odo = 0, move }: ClipTime): number {
  const n = clip.frames.length;
  switch (clip.kind) {
    case 'loop':
      return wrap(Math.floor(t / clip.hold), n);
    case 'stride':
      return Math.min(n - 1, Math.floor((wrap(odo, clip.length) / clip.length) * n));
    case 'attack': {
      if (!move) return 0;
      const active = t - move.startup;
      if (clip.lead) {
        const { lead } = clip;
        if (active < 0) return Math.floor((t / move.startup) * lead);
        if (active < move.active) return lead;
        return Math.min(n - 1, lead + 1 + Math.floor(((active - move.active) / move.recovery) * (n - lead - 1)));
      }
      if (active < 0) return 0;
      const half = Math.round(move.recovery * clip.split);
      if (active < move.active) return 1;
      return Math.min(n - 1, active - move.active < half ? 2 : 3);
    }
    case 'once': {
      let end = 0;
      const i = clip.holds.findIndex((hold) => t < (end += hold));
      return i < 0 ? n - 1 : i;
    }
  }
}

/** 選んだクリップと、その中の時間。index があればコマを直接選ぶ */
interface Cue extends ClipTime {
  clip: string;
  index?: number;
  dx?: number;
  dy?: number;
}

const tremble = (t: number): number => ((t >> 1) % 2 ? 0.35 : -0.35);

/** 被弾・ダウンは主人公と敵で共通 */
function damageCue(f: Player | Foe): Cue | null {
  const { t } = f;
  switch (f.state) {
    case 'hurt':
      return { clip: f.hurtLow ? 'hurtLow' : 'hurtHigh', t };
    case 'air':
      return { clip: 'air', index: f.vy > 0 ? 0 : 1 };
    case 'lie': {
      const rising = t - (f.lieTime - RISE_EARLY);
      return f.hp > 0 && rising >= 0 ? { clip: 'getup', t: rising } : { clip: 'down', t };
    }
    case 'dying':
      return { clip: 'down', t: 99 };
    case 'getup':
      return { clip: 'getup', t: RISE_EARLY + t };
    default:
      return null;
  }
}

/** 覚醒の素手の絵は炎の技だけ */
const strikeClip = (p: Player, name: string): string =>
  p.awakened ? (name === 'highKick' ? 'fireHigh' : name) : (UNLIT[name] ?? name);
/** 炎の技の途中で覚醒が切れたときは、似た技の絵で終わらせる */
const UNLIT: Record<string, string> = { firePunch: 'straight', fireHigh: 'highKick', fireBack: 'backKick', shoryuken: 'upper' }; // prettier-ignore

function playerCue(p: Player, clearedFor: number): Cue {
  const { t, odo } = p;
  const damaged = damageCue(p);
  if (damaged) return damaged;
  const held = p.weapon?.type;
  const { attack: a } = p;
  switch (p.state) {
    case 'walk':
      return { clip: held ? `${held}Walk` : 'walk', odo };
    case 'dash':
      return { clip: 'dash', odo };
    case 'attack': {
      const { name, move, t: at } = a!;
      const clip = p.swinging ? `${p.swinging}Swing` : strikeClip(p, name);
      return { clip, t: at, move, dy: riseOf(name, at) };
    }
    case 'jump':
      if (a) return { clip: 'tatsumaki', t: a.t };
      return { clip: 'jump', index: t <= 2 ? 0 : p.vy > APEX ? 1 : p.vy >= -APEX ? 2 : 3 };
    case 'sp': {
      const { name, move, t: at } = a!;
      if (name === 'special') return { clip: 'tatsumaki', t: at };
      if (name.endsWith('Finish')) return { clip: 'omniFinish', t: at, move, dy: riseOf(name, at) };
      return at < move.startup ? { clip: 'omniCharge', t: at } : { clip: 'omniRush', t: at - move.startup };
    }
    case 'awaken':
      return { clip: 'transform', t };
    case 'grab':
      return p.kneeT > 0 ? { clip: 'knee', t: 12 - p.kneeT } : { clip: 'grab' };
    case 'throw':
    case 'pickup':
    case 'land':
      return { clip: p.state, t };
    default:
      // 倒し切ったときの構えから、立ち止まってからの時間で始める
      if (clearedFor >= 0) return { clip: 'victory', t: Math.min(t, clearedFor) };
      if (p.mealT > 0) {
        const eating = HEAL_MOTION.total - p.mealT;
        if (eating >= HEAL_MOTION.eat) return { clip: 'healed', t: eating - HEAL_MOTION.eat };
        return { clip: p.meal === 'ramen' ? 'eatRamen' : 'eatNikuman', t: eating };
      }
      return held ? { clip: `${held}Idle` } : { clip: 'idle', t };
  }
}

function enemyCue(e: Enemy): Cue {
  const { t, odo } = e;
  // 飛び蹴りの着地の隙。被弾と同じ state だが、殴られた回数は増えていない
  if (e.state === 'hurt' && e.hurtCount === 0 && e.type === 'speed') return { clip: 'leap', index: 3 };
  const damaged = damageCue(e);
  if (damaged) return damaged;
  switch (e.state) {
    case 'walk': {
      const since = (e.d.retreat ?? 0) - e.retreatT;
      if (e.retreatT > 0 && since < 28) return { clip: 'retreat', t: since, dy: riseOf('retreat', since) };
      return { clip: 'walk', odo };
    }
    case 'windup':
      return { clip: (e.next ?? e.d.moves[0][1]).clip!, index: 0 };
    case 'attack':
      return { clip: e.attack!.move.clip!, t: e.attack!.t, move: e.attack!.move };
    case 'evade':
      return { clip: 'evade', t };
    case 'grabbed':
      return { clip: 'grabbed', dx: tremble(t) };
    default:
      return { clip: 'idle', t };
  }
}

function bossCue(b: Boss): Cue {
  const { t, odo } = b;
  const damaged = damageCue(b);
  if (damaged) return damaged;
  switch (b.state) {
    case 'walk':
      return { clip: 'walk', odo };
    case 'windup':
      return { clip: b.next === 'twin' ? 'swing' : b.next, index: 0 };
    case 'chargeWindup':
      return { clip: 'chargeReady' };
    case 'charge':
      return { clip: 'charge', t };
    case 'attack': {
      const { move, t: at } = b.attack!;
      // 回り終えた後の硬直は、正面へ向き直った 1 枚目で止める
      if (move.spin && at >= move.startup + move.active) return { clip: 'spin', index: 0 };
      return { clip: move.clip!, t: move.spin ? Math.max(0, at - move.startup) : at, move };
    }
    case 'guard':
      return { clip: 'guard', index: b.flash > 0 ? 1 : 0 };
    case 'backstep':
      return { clip: 'backstep', index: b.vy > -1 ? 0 : 1 };
    case 'taunt':
      return { clip: 'taunt', t };
    default:
      return { clip: 'idle', t };
  }
}

/** PS2 素材で描くコマ。その組の素材がなければ null を返し、今までの絵に任せる */
export function clipLook(f: Player | Foe, clearedFor: number): Look | null {
  const set: CellSet = f.kind === 'enemy' ? f.type : f.awakened ? 'awaken' : 'player';
  const frames = ps2Frames(set);
  if (!frames) return null;
  const cue = f.kind === 'player' ? playerCue(f, clearedFor) : f.isBoss ? bossCue(f) : enemyCue(f);
  const clip = CLIPS[set][cue.clip] ?? CLIPS[set].idle;
  const name = clip.frames[cue.index ?? frameIndex(clip, cue)];
  const frame = frames[name];
  if (!frame) return null;
  const face = f.attack && (cue.clip === 'spin' || f.attack.name === 'special') ? f.aim : f.face;
  return { frame, flip: face < 0, rot: 0, sx: 1, sy: 1, dx: cue.dx ?? 0, dy: cue.dy ?? 0, name, ps2: true };
}
