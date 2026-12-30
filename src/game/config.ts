// ゲーム全体の調整値。長さは論理座標（320×180）、時間はフレーム（60fps）単位。
import type { HitSpec, Move } from './types';

export const VIEW_W = 320;
export const VIEW_H = 180;
/** 奥行き（z）の移動範囲 */
export const Z_MIN = 108;
export const Z_MAX = 168;
/** 攻撃が当たる奥行きの許容差 */
export const HIT_DEPTH = 14;
export const GRAVITY = 0.25;
/** キャラクターと小物を描く大きさ。当たり判定と間合いも同じ倍率にする（現行版の技で動かすときは 1 倍） */
export const CHAR_SIZE = 1.2;

/** 主人公スプライトのコマ番号 */
export const PLAYER_FRAME = {
  idle: 0,
  walk1: 1,
  walk2: 2,
  dash: 3,
  jab: 4,
  straight: 5,
  upper: 6,
  jumpKick: 7,
  spin: 8,
  grab: 9,
  hurt: 10,
  down: 11,
} as const;

/** 雑魚スプライトのコマ番号 */
export const ENEMY_FRAME = {
  idle: 0,
  walk1: 1,
  walk2: 2,
  approach: 3,
  jab: 4,
  hook: 5,
  kick: 6,
  windup: 7,
  guard: 8,
  stun: 9,
  hurt: 10,
  down: 11,
} as const;

/** ボススプライトのコマ番号 */
export const BOSS_FRAME = {
  idle: 0,
  walk1: 1,
  walk2: 2,
  charge: 3,
  raise: 4,
  swing: 5,
  slam: 6,
  kick: 7,
  taunt: 8,
  guard: 9,
  hurt: 10,
  down: 11,
} as const;

/** props シートのコマ番号 */
export const PROP_FRAME = {
  drum: 0,
  drumBroken: 1,
  crate: 2,
  crateBroken: 3,
  flash: 12,
  blast: 13,
  dust: 14,
  go: 15,
} as const;

export const PLAYER = {
  hp: 100,
  hpPerLv: 20,
  atk: 12,
  atkPerLv: 3,
  spdX: 1.8,
  dashX: 3,
  spdZ: 1.1,
  lives: 2,
  extraLifeEvery: 20000,
  jumpV: 4.3,
  spCostRatio: 0.12,
  hurtW: 20,
  hurtH: 62,
};

/** 主人公の攻撃判定つきの技 */
export const PLAYER_MOVES = {
  jab: {
    mult: 1,
    startup: 3,
    active: 3,
    recovery: 9,
    box: { ox: 5, oy: 41, w: 28, h: 18 },
    frame: PLAYER_FRAME.jab,
    kb: 0.8,
  },
  straight: {
    mult: 1.2,
    startup: 4,
    active: 3,
    recovery: 11,
    box: { ox: 5, oy: 38, w: 33, h: 18 },
    frame: PLAYER_FRAME.straight,
    kb: 1,
  },
  upper: {
    mult: 1.8,
    startup: 6,
    active: 4,
    recovery: 20,
    box: { ox: 3, oy: 32, w: 30, h: 42 },
    frame: PLAYER_FRAME.upper,
    kb: 2.6,
    launch: 3.4,
    finisher: true,
    shake: [3, 6],
  },
  highKick: {
    mult: 1.35,
    startup: 5,
    active: 5,
    recovery: 14,
    box: { ox: 5, oy: 36, w: 42, h: 34 },
    frame: PLAYER_FRAME.jumpKick,
    kb: 1.4,
    stop: 5,
    shake: [2, 4],
  },
  /** コンボの締めの後ろ回し蹴り。背中を向けて回る分、出だしが長い */
  backKick: {
    mult: 1.8,
    startup: 9,
    active: 5,
    recovery: 20,
    box: { ox: 3, oy: 28, w: 40, h: 40 },
    frame: PLAYER_FRAME.jumpKick,
    kb: 3,
    launch: 3.4,
    finisher: true,
    shake: [3, 6],
  },
  /** 覚醒中の素手のコンボ: パンチ → ハイキック → 後ろ回し蹴り → 昇竜拳。3 段目までは浮かせず、昇竜拳につなぐ */
  firePunch: {
    mult: 1,
    startup: 3,
    active: 3,
    recovery: 9,
    box: { ox: 3, oy: 34, w: 44, h: 32 },
    frame: PLAYER_FRAME.straight,
    kb: 0.8,
    stop: 5,
    shake: [2, 4],
  },
  fireHigh: {
    mult: 1.35,
    startup: 5,
    active: 5,
    recovery: 12,
    box: { ox: 3, oy: 30, w: 46, h: 50 },
    frame: PLAYER_FRAME.jumpKick,
    kb: 1,
    stop: 5,
    shake: [2, 5],
  },
  fireBack: {
    mult: 1.6,
    startup: 8,
    active: 6,
    recovery: 15,
    box: { ox: -40, oy: 24, w: 90, h: 46 },
    depth: 22,
    frame: PLAYER_FRAME.jumpKick,
    kb: 1.2,
    stop: 7,
    shake: [3, 7],
  },
  /** 昇竜拳: まわりの敵を前後・手前・奥までまとめて打ち上げる */
  shoryuken: {
    mult: 2.6,
    startup: 7,
    active: 14,
    recovery: 20,
    box: { ox: -78, oy: 0, w: 156, h: 120 },
    depth: 44,
    frame: PLAYER_FRAME.upper,
    kb: 2.6,
    launch: 5,
    finisher: true,
    stop: 9,
    shake: [6, 16],
  },
  dashAtk: {
    mult: 1.6,
    startup: 3,
    active: 10,
    recovery: 18,
    box: { ox: 3, oy: 22, w: 33, h: 33 },
    frame: PLAYER_FRAME.dash,
    kb: 2.8,
    launch: 2.6,
    finisher: true,
    shake: [2, 5],
  },
  jumpKick: {
    mult: 1.4,
    startup: 2,
    active: 18,
    recovery: 0,
    box: { ox: 3, oy: 8, w: 35, h: 28 },
    frame: PLAYER_FRAME.jumpKick,
    kb: 2,
    launch: 2.2,
    finisher: false,
  },
  /** 竜巻旋風脚: 回りながら浮いたまま前進し、前後の敵に最大 4 回当たる */
  tatsumaki: {
    mult: 0.55,
    startup: 3,
    active: 33,
    recovery: 0,
    every: 9,
    box: { ox: -38, oy: 4, w: 76, h: 40 },
    depth: 18,
    frame: PLAYER_FRAME.spin,
    kb: 2.4,
    stop: 2,
    aura: 2,
  },
  /** 八三次百裂拳！ の気合溜め（startup）・全方位の連打・衝撃波の締め */
  rush: {
    mult: 0.2,
    startup: 8,
    active: 48,
    recovery: 0,
    every: 6,
    box: { ox: -62, oy: 0, w: 124, h: 70 },
    depth: 34,
    frame: PLAYER_FRAME.spin,
    kb: 0.4,
    stop: 1,
    aura: 1,
  },
  rushFinish: {
    mult: 1.6,
    startup: 5,
    active: 8,
    recovery: 18,
    box: { ox: -84, oy: 0, w: 168, h: 80 },
    depth: 60,
    frame: PLAYER_FRAME.straight,
    kb: 4.4,
    launch: 4,
    finisher: true,
    stop: 10,
    shake: [5, 14],
  },
  /** 覚醒中の 超八三次百裂拳！ */
  ultRush: {
    mult: 0.25,
    startup: 14,
    active: 84,
    recovery: 0,
    every: 6,
    box: { ox: -78, oy: 0, w: 156, h: 78 },
    depth: 46,
    frame: PLAYER_FRAME.spin,
    kb: 0.3,
    stop: 1,
    aura: 0,
  },
  /** 跳び上がって、床へ拳を打ち込む */
  ultFinish: {
    mult: 3,
    startup: 22,
    active: 10,
    recovery: 26,
    box: { ox: -320, oy: 0, w: 640, h: 90 },
    depth: 60,
    frame: PLAYER_FRAME.straight,
    kb: 5.4,
    launch: 4.6,
    finisher: true,
    stop: 16,
    shake: [8, 24],
    aura: 0,
  },
  special: {
    mult: 2.4,
    startup: 4,
    active: 26,
    recovery: 10,
    box: { ox: -42, oy: 0, w: 84, h: 66 },
    frame: PLAYER_FRAME.spin,
    kb: 3.4,
    launch: 3.6,
    finisher: true,
    shake: [4, 8],
  },
  rise: {
    mult: 1.2,
    startup: 3,
    active: 8,
    recovery: 10,
    box: { ox: -32, oy: 4, w: 64, h: 40 },
    frame: PLAYER_FRAME.jumpKick,
    kb: 2.6,
    launch: 2.4,
    finisher: true,
  },
} satisfies Record<string, Move>;

/** 掴みから派生する、攻撃判定を持たない技 */
export const GRAB_HITS = {
  knee: { mult: 0.9, kb: 0 },
  throw: { mult: 2, kb: 3.6, launch: 3, finisher: true, shake: [3, 6] },
  thrown: { mult: 1, kb: 2.4, launch: 2.4 },
} satisfies Record<string, HitSpec>;

/** 闘気ゲージ（0〜100）の増え方 */
export const AURA = { max: 100, hit: 4, kill: 15, hurt: 6 };

export const AWAKEN = {
  frames: 18 * 60,
  atk: 1.5,
  /** 移動と、すべての行動の進む速さ */
  speed: 1.3,
  /** ジャンプの初速 */
  jump: 1.2,
  /** 素手の地上攻撃は炎をまとい、少なくともここまで届く */
  kickReach: 44,
  /** 竜巻旋風脚が左右に届く距離 */
  spinReach: 54,
  /** 空中で向きを変えられる強さ */
  airControl: 0.25,
  /** ヒットストップの倍率 */
  stop: 0.6,
  /** 変身の長さと、衝撃波が出るまで */
  transform: 48,
  burstAt: 8,
  /** 超必殺技 1 回で減る覚醒時間 */
  ultCost: 5 * 60,
  waveRange: 150,
  wave: { mult: 0.8, kb: 4.4, launch: 3, finisher: true, shake: [6, 16], aura: 0 } satisfies HitSpec,
};

/** 必殺技の名前。カットインと技の一覧で使う */
export const SPECIAL_NAMES = { rush: '八三次百裂拳！', ultimate: '超八三次百裂拳！' };

/** 食べ物に触れた後、立ち止まっていれば見せる動き。eat までが食事、残りが回復完了。操作は止めない */
export const HEAL_MOTION = { eat: 17, total: 27 };

/** 掴みの成立範囲・持続・投げの巻き込み範囲 */
export const GRAB = { dx: 23, dz: 6, hold: 90, knees: 2, cooldown: 30, splash: 24, splashPlus: 40 };

export const UPGRADES = {
  hp: { name: '最大HP', unit: '+20', costs: [120, 240, 400, 640] },
  atk: { name: '攻撃力', unit: '+3', costs: [120, 240, 400, 640] },
  sp: { name: '必殺技', unit: '倍率+0.3', costs: [100, 200, 340, 520] },
};

export const SP_MULT_PER_LV = 0.3;

export const SKILLS = {
  airSpin: { name: '空中旋風', how: '空中で SP', cost: 300 },
  rise: { name: '起き上がり蹴り', how: 'ダウン中に ATK', cost: 350 },
  bigThrow: { name: '豪快投げ', how: '投げの巻き込み範囲と威力アップ', cost: 450 },
};

/** HARD の倍率 */
export const HARD = { hp: 1.5, atk: 1.4, credits: 1.5 };

export const COMBO = { mult5: 1.1, mult10: 1.2, timeout: 180 };

export const WEAPONS = {
  pipe: { name: 'PIPE', bonus: 8, dur: 8, frame: 6, grip: [-9, 4], reach: 10 },
  bokken: { name: 'BOKKEN', bonus: 12, dur: 6, frame: 7, grip: [-6, 5], reach: 10 },
};

export interface ItemDef {
  frame: number;
  heal?: number;
  weapon?: WeaponId;
  credits?: number;
  score?: number;
  /** 触れるだけで取得する */
  auto?: boolean;
}
export const ITEMS = {
  nikuman: { frame: 4, heal: 0.35 },
  ramen: { frame: 5, heal: 0.7 },
  pipe: { frame: 6, weapon: 'pipe' },
  bokken: { frame: 7, weapon: 'bokken' },
  coin: { frame: 8, credits: 10, score: 200, auto: true },
  coin2: { frame: 9, credits: 20, score: 300, auto: true },
  bills: { frame: 10, credits: 50, score: 500, auto: true },
  star: { frame: 11, score: 2000, auto: true },
} satisfies Record<string, ItemDef>;

export type UpgradeId = keyof typeof UPGRADES;
export type SkillId = keyof typeof SKILLS;
export type WeaponId = keyof typeof WEAPONS;
export type ItemId = keyof typeof ITEMS;

/** 武器を握る手の位置（足元基準） */
export const WEAPON_HAND: Partial<Record<number, [number, number]>> = {
  [PLAYER_FRAME.idle]: [15, 34],
  [PLAYER_FRAME.walk1]: [18, 35],
  [PLAYER_FRAME.walk2]: [17, 35],
  [PLAYER_FRAME.dash]: [33, 42],
  [PLAYER_FRAME.jab]: [32, 52],
  [PLAYER_FRAME.straight]: [37, 49],
  [PLAYER_FRAME.upper]: [14, 71],
  [PLAYER_FRAME.jumpKick]: [18, 38],
  [PLAYER_FRAME.grab]: [32, 42],
  [PLAYER_FRAME.hurt]: [14, 34],
};
