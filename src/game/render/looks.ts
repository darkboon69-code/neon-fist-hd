// キャラクターの状態から、描くコマと傾き・伸び縮みを決める。
// 溜めや怯みなど専用のコマがない動きは、傾きと揺れをつけて補う。
// 追加シート（assets/sprites/）のコマがまだない場合は、元からあるコマで代用する。
import type { CellSet } from '../../assets/manifest';
import { cell, hasCells, legacyFrame, type DrawOptions, type Frame } from '../../engine/sprites';
import { BOSS_FRAME, HEAL_MOTION } from '../config';
import type { Boss } from '../entities/boss';
import type { Enemy, Foe } from '../entities/enemy';
import type { Player } from '../entities/player';
import { clipLook } from './clips';

type Pose = Pick<DrawOptions, 'rot' | 'sx' | 'sy'> & { dx?: number; dy?: number; flip?: boolean };

export interface Look {
  frame: Frame;
  flip: boolean;
  rot: number;
  sx: number;
  sy: number;
  /** 足元からのずれ（dx は向いている方向が正） */
  dx: number;
  dy: number;
  /** HD のコマ名。既存スプライトなら空 */
  name: string;
  /** PS2 素材のコマ */
  ps2?: boolean;
}

type Choice = [string, Pose?];

/** 待機・歩き・攻撃の絵に武器が描き込まれているコマ */
const armed = (p: Player, pose: string): string | null => {
  const name = p.weapon ? p.weapon.type + pose : '';
  return name && cell(p.awakened ? 'awaken' : 'player', name) ? name : null;
};
/** 0, 1, 2, 1 と往復する */
const pingPong = (step: number): number => [0, 1, 2, 1][step & 3];

/** 仰向けに倒れた姿勢。のけぞりのコマを寝かせ、縦につぶして手足の浮きを抑える */
const LYING: Pose = { rot: -1.42, dx: 31, dy: -8, sy: 0.66 };
const FOE_LYING: Pose = { rot: -1.2, dx: 31, dy: -4, sy: 0.66 };
const SPEED_LYING: Pose = { rot: -0.95, dx: 29, dy: -2, sy: 0.7 };

export function lookOf(f: Player | Foe, clearedFor = -1): Look | null {
  const ps2 = clipLook(f, clearedFor);
  if (ps2) return ps2;
  const cleared = clearedFor >= 0;
  const set = setOf(f);
  const [name, pose = {}]: Choice = set ? choose(f, cleared) : [''];
  const frame = (set && cell(set, name)) || legacyFrame(f.sheet, f.frame);
  if (!frame) return null;
  const { rot = 0, sx = 1, sy = 1, dx = 0, dy = 0, flip = false } = pose;
  return { frame, flip: f.face < 0 !== flip, rot, sx, sy, dx, dy, name };
}

function setOf(f: Player | Foe): CellSet | null {
  if (f.kind === 'enemy') return hasCells(f.type) ? f.type : null;
  const awakened = f.awakened && hasCells('awaken');
  return awakened ? 'awaken' : hasCells('player') ? 'player' : null;
}

function choose(f: Player | Foe, cleared: boolean): Choice {
  if (f.kind === 'player') return playerPose(f, cleared);
  return f.isBoss ? bossPose(f) : enemyPose(f);
}

const breathe = (t: number): Pose => ({ sy: 1 + Math.sin(t * 0.09) * 0.012 });
const stride = (t: number): Pose => ({ rot: Math.sin(t * 0.36) * 0.045, dy: -Math.abs(Math.sin(t * 0.36)) * 2.2 });

function playerPose(p: Player, cleared: boolean): Choice {
  const { t } = p;
  const a = p.awakened;
  const pick = (normal: string, awakened: string) => (a ? awakened : normal);
  switch (p.state) {
    case 'walk': {
      const step = (t / 7) | 0;
      const carrying = armed(p, `Walk${pingPong(step) + 1}`);
      if (carrying) return [carrying];
      return a ? ['awakenWalk', stride(t * 0.7)] : [`walk${(step & 3) + 1}`];
    }
    case 'dash':
      return [pick('dash', 'awakenDash'), stride(t * 1.3)];
    case 'attack':
      return strike(p, a);
    case 'jump':
      if (p.attack?.name === 'tatsumaki') {
        // 右 → 正面 → 左 → 背面 と 90 度ずつ回る
        const turn = ((p.attack.t / 3) | 0) & 3;
        const name = `tatsumaki${turn + 1}`;
        if (cell(a ? 'awaken' : 'player', name)) return [name];
        // 回転の絵がない間は、1 枚の蹴りを横につぶしながら裏返して回す
        return [pick('specialRush', 'awakenTornadoKick'), { sx: [1, 0.5, -1, -0.5][turn] }];
      }
      if (p.attack) return [pick('jumpKick', 'awakenTornadoKick')];
      return [pick('dash', 'awakenDash'), { rot: p.vy > 0 ? -0.12 : 0.05 }];
    case 'sp':
      return special(p, a);
    case 'awaken':
      return ['awakenTransform', { dx: (t >> 1) % 2 ? 0.8 : -0.8 }];
    case 'pickup':
    case 'getup':
      return [pick('grab', 'awakenIdle'), { sy: 0.84 }];
    case 'grab':
      return t < 7 && p.held && p.held.flash > 0
        ? [pick('walk1', 'awakenWalk'), { rot: -0.1, dx: 5, dy: -2 }]
        : [pick('grab', 'awakenIdle')];
    case 'throw':
      return [pick('straight', 'awakenStraight')];
    case 'hurt':
      return [pick('hurt', 'awakenHurt')];
    case 'air':
      if (p.vy > 0) return [pick('hurt', 'awakenHurt'), { rot: -0.35 }];
      return a ? ['awakenHurt', LYING] : ['down'];
    case 'lie':
    case 'dying':
      return a ? ['awakenHurt', LYING] : ['down'];
    default:
      if (cleared && a) return ['awakenVictory', breathe(t)];
      if (p.mealT > 0) return meal(p, a);
      return [armed(p, 'Idle') ?? pick('idle1', 'awakenIdle'), breathe(t)];
  }
}

function meal(p: Player, a: boolean): Choice {
  const { mealT } = p;
  const eating = mealT > HEAL_MOTION.total - HEAL_MOTION.eat;
  if (a) return eating ? ['awakenIdle', { sy: 1 + Math.sin(mealT * 0.9) * 0.015 }] : ['awakenVictory'];
  const name = eating ? (p.meal === 'ramen' ? 'eatRamen' : 'eatNikuman') : 'healed';
  // もぐもぐと小さく上下させる
  if (cell('player', name)) return [name, { sy: 1 + (eating ? Math.sin(mealT * 0.9) * 0.012 : 0) }];
  return ['grab', { sy: 0.84 }];
}

function strike(p: Player, a: boolean): Choice {
  const { name, t, move } = p.attack!;
  // 出だしは引いて、当たる瞬間に踏み込む
  const push: Pose = t < move.startup ? { dx: -2, rot: -0.04 } : { dx: Math.max(0, 3 - (t - move.startup) * 0.4) };
  if (p.flameKicking && cell('awaken', 'kick1')) {
    // コンボの 1 段目から順に: 踏み込み蹴り → 連続蹴り A → 連続蹴り B → 蹴り上げ。ダッシュ攻撃は踏み込み蹴り
    let step = Math.max(0, ['jab', 'straight', 'highKick', 'backKick'].indexOf(name)) + 1;
    // 連続蹴りは A と B を素早く入れ替え、何度も蹴っているように見せる
    const flurry = t < move.startup + move.active + 5 && ((t / 3) | 0) % 2 === 1;
    if (flurry && (step === 2 || step === 3)) step = 5 - step;
    return [`kick${step}`, push];
  }
  if (p.swinging) {
    const swing = p.swinging + (t < move.startup ? 'Windup' : 'Swing');
    if (cell(a ? 'awaken' : 'player', swing)) return [swing, push];
  }
  switch (name) {
    case 'jab':
      return [a ? 'awakenJab' : 'jab', push];
    case 'highKick':
    case 'backKick':
    case 'rise':
      if (a || cell('player', 'highKick')) return ['highKick', push];
      // 上着ありのハイキックの絵がない間は、飛び蹴りを起こして使う
      return ['jumpKick', { rot: -0.52, dx: -3, dy: -5 }];
    case 'upper':
      return [a ? 'awakenUpper' : 'upper', { dy: t < move.startup ? 2 : -Math.max(0, 5 - (t - move.startup) * 0.4) }];
    default:
      return [a ? 'awakenStraight' : 'straight', push];
  }
}

function special(p: Player, a: boolean): Choice {
  const { name, t, move } = p.attack!;
  const shake = (t % 3) - 1;
  if (name === 'special') return [a ? 'awakenTornadoKick' : 'specialRush'];
  // 追加シートの全方位百裂拳は上着ありの絵なので、上半身裸の覚醒中は覚醒の絵で同じ流れを作る
  const omni = !a && !!cell('player', 'omniRushA');
  if (name === 'rush' || name === 'ultRush') {
    if (t < move.startup) {
      if (omni) return ['omniCharge', { dx: shake * 0.6 }];
      return [a ? 'awakenIdle' : 'idle1', { sy: 0.94, dx: shake }];
    }
    const second = ((t / 3) | 0) % 2 === 1;
    // 左右を入れ替えながら打ち、四方へ拳を飛ばす
    if (a) return ['awakenSuperFinisher', { dx: shake * 1.6, dy: second ? -0.8 : 0, flip: second }];
    if (omni) return [second ? 'omniRushB' : 'omniRushA', { dx: shake }];
    return [second ? 'jab' : 'straight', { dx: shake * 1.4 }];
  }
  if (omni) return [t < move.startup ? 'omniCharge' : 'omniFinish'];
  if (a) return t < move.startup ? ['awakenIdle', { sy: 0.92 }] : ['awakenVictory', { dx: shake * 0.6 }];
  if (t < move.startup) return [a ? 'awakenIdle' : 'idle1', { dx: -5, rot: -0.12 }];
  return ['straight', { dx: 7 }];
}

/** 歩きのコマを替える間隔。足の速い敵ほど短い */
const WALK_PACE: Record<Foe['type'], number> = {
  grunt: 8,
  knife: 7,
  heavy: 12,
  speed: 4,
  bancho: 10,
  yojimbo: 8,
  sosui: 9,
};
function walking(f: Foe): Choice {
  const name = `walk${pingPong((f.t / WALK_PACE[f.type]) | 0) + 1}`;
  return cell(f.type, name) ? [name] : ['idle', stride(f.t * (f.isBoss ? 0.8 : 1))];
}

/** 倒れてから起き上がるまで。立ち上がる前の少しの間も、膝をついた絵を見せる */
const KNEEL_EARLY = 12;
function downed(f: Foe, lying: Pose, getup: Pose): Choice {
  const rising = f.state === 'getup' || (f.state === 'lie' && f.hp > 0 && f.t >= f.lieTime - KNEEL_EARLY);
  if (rising && cell(f.type, 'getup')) return ['getup'];
  if (f.state === 'getup') return ['idle', getup];
  return cell(f.type, 'down') ? ['down', { dy: 3 }] : ['hurt', lying];
}

/** 攻撃のコマは、判定が消えて少したったら構えに戻す */
const swinging = (f: Foe, hold = 12) => f.attack!.t < f.attack!.move.startup + f.attack!.move.active + hold;
const tremble = (t: number) => ((t >> 1) % 2 ? 0.7 : -0.7);

function enemyPose(e: Enemy): Choice {
  const { t } = e;
  const lying = e.type === 'speed' ? SPEED_LYING : FOE_LYING;
  switch (e.state) {
    case 'walk':
      return walking(e);
    case 'windup':
      return ['idle', { rot: -0.13, dx: tremble(t) - 3 }];
    case 'attack':
      return swinging(e) ? ['attack'] : ['idle', { rot: 0.08 }];
    case 'evade':
      return ['idle', { rot: -0.18 }];
    case 'grabbed':
      return ['hurt', { rot: 0.22, dx: tremble(t) * 0.5 }];
    case 'hurt':
      return ['hurt', { dx: e.flash > 0 ? tremble(t) * 2 : 0 }];
    case 'air':
      return e.vy > 0 ? ['hurt', { rot: -0.4 }] : downed(e, lying, {});
    case 'lie':
    case 'dying':
    case 'getup':
      return downed(e, lying, { sy: 0.8 });
    default:
      return ['idle', breathe(t)];
  }
}

function bossPose(b: Boss): Choice {
  const { t } = b;
  switch (b.state) {
    case 'walk':
      return walking(b);
    case 'windup':
      return ['idle', { rot: -0.15, dx: tremble(t) - 5, sy: 1.02 }];
    case 'chargeWindup':
      return ['idle', { rot: 0.12, dx: tremble(t) - 4, sy: 0.93 }];
    case 'charge':
      return ['special', { dy: -Math.abs(Math.sin(t * 0.5)) * 2 }];
    case 'attack': {
      const { move } = b.attack!;
      if (!swinging(b, 16)) return ['idle', { rot: 0.07 }];
      // 地面に叩きつける技は前へ大きく倒す。用心棒と総帥は必殺のコマを使う
      if (move.spin) return ['special'];
      if (move.frame !== BOSS_FRAME.slam) return ['attack'];
      return b.type === 'bancho' ? ['attack', { rot: 0.24, dx: 4 }] : ['special'];
    }
    case 'guard':
      return ['idle', { sy: 0.9, rot: -0.06 }];
    case 'backstep':
      return ['idle', { rot: -0.2 }];
    case 'taunt':
      return ['idle', { sy: 1 + Math.sin(t * 0.4) * 0.03 }];
    case 'hurt':
      return ['hurt', { dx: b.flash > 0 ? tremble(t) * 2 : 0 }];
    case 'air':
      return b.vy > 0 ? ['hurt', { rot: -0.4 }] : downed(b, FOE_LYING, {});
    case 'lie':
    case 'dying':
    case 'getup':
      return downed(b, FOE_LYING, { sy: 0.9, rot: -0.06 });
    default:
      return ['idle', breathe(t)];
  }
}

/** 武器を後から描き足すコマで、武器を握る手の位置（足元基準） */
const HANDS: Record<string, [number, number]> = {
  idle1: [19, 51],
  walk1: [19, 47],
  dash: [21, 39],
  jab: [31, 50],
  straight: [32, 50],
  upper: [17, 71],
  jumpKick: [20, 30],
  grab: [26, 47],
  hurt: [22, 44],
  awakenIdle: [18, 53],
  awakenWalk: [17, 31],
  awakenDash: [21, 39],
  awakenJab: [30, 50],
  awakenStraight: [33, 45],
  awakenUpper: [15, 71],
  awakenHurt: [22, 44],
};
export const handOf = (look: Look): [number, number] | undefined => HANDS[look.name];
