import { BOSS_FRAME, ENEMY_FRAME } from '../config';
import type { SheetId } from '../../assets/atlas';
import type { Box, Move } from '../types';

export type EnemyId = 'grunt' | 'knife' | 'heavy' | 'speed';
export type BossId = 'bancho' | 'yojimbo' | 'sosui';
export type FoeId = EnemyId | BossId;

export interface EnemyDef {
  sheet: SheetId;
  name: string;
  jp: string;
  desc: string;
  hp: number;
  atk: number;
  def: number;
  speed: [number, number];
  hurtW: number;
  hurtH: number;
  score: number;
  credits: number;
  /** 攻撃時に取る間合い */
  stand: number;
  /** 攻撃を始める距離 */
  range: number;
  windup: number;
  cool: [number, number];
  /** [出現確率, 技] */
  moves: [number, Move][];
  knife?: boolean;
  big?: boolean;
  /** 攻撃後に離れるフレーム数 */
  retreat?: number;
  /** 怯むまでの蓄積ダメージ */
  poise?: number;
  /** この HP 割合以下で掴める */
  grabBelow?: number;
  /** 回避の確率 */
  evade?: number;
}

export type BossMoveId = 'kick' | 'swing' | 'slam' | 'twin' | 'spin' | 'quake';
export type BossMoveWeights = Partial<Record<BossMoveId, number>>;

export interface BossDef {
  sheet: SheetId;
  name: string;
  jp: string;
  desc: string;
  hp: number;
  power: number;
  def: number;
  speed: number;
  poise: number;
  credits: number;
  score: number;
  hurtW: number;
  hurtH: number;
  /** 予備動作の長さの倍率 */
  windup: number;
  cool: [number, number];
  guard: number;
  backstep?: number;
  moves: BossMoveWeights;
  /** 第2形態を持つボス用 */
  forms?: number;
  hp2?: number;
  power2?: number;
  speed2?: number;
  moves2?: BossMoveWeights;
}

const move = (
  mult: number,
  startup: number,
  active: number,
  recovery: number,
  [ox, oy, w, h]: [number, number, number, number],
  frame: number,
  kb: number,
  extra: Partial<Move> = {},
): Move => ({ mult, startup, active, recovery, box: { ox, oy, w, h }, frame, kb, ...extra });

const box = (ox: number, oy: number, w: number, h: number): Box => ({ ox, oy, w, h });

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  grunt: {
    sheet: 'grunt',
    name: 'THUG',
    jp: 'チンピラ',
    desc: '数で押す街のごろつき。',
    hp: 42,
    atk: 6,
    def: 2,
    speed: [0.85, 1.05],
    hurtW: 20,
    hurtH: 60,
    score: 500,
    credits: 10,
    stand: 30,
    range: 42,
    windup: 16,
    cool: [50, 110],
    moves: [
      [0.45, move(1, 3, 4, 16, [5, 38, 28, 18], ENEMY_FRAME.jab, 1, { clip: 'jab', lunge: 0.8 })],
      [0.35, move(1.3, 4, 4, 20, [5, 37, 29, 18], ENEMY_FRAME.hook, 1.6, { clip: 'hook', lunge: 0.8 })],
      [0.2, move(1.5, 5, 5, 24, [8, 10, 30, 22], ENEMY_FRAME.kick, 2.2, { clip: 'kick', down: true, lunge: 0.8 })],
    ],
  },
  knife: {
    sheet: 'knife',
    name: 'KNIFER',
    jp: 'ナイフ使い',
    desc: '踏み込んで突き、すぐ離れる。空振りの隙を狙え。',
    knife: true,
    hp: 36,
    atk: 8,
    def: 1,
    speed: [1, 1.2],
    hurtW: 20,
    hurtH: 60,
    score: 700,
    credits: 15,
    stand: 48,
    range: 62,
    windup: 20,
    cool: [70, 120],
    retreat: 50,
    moves: [
      [0.65, move(1.3, 3, 7, 26, [5, 40, 40, 16], ENEMY_FRAME.jab, 1.4, { clip: 'stab', lunge: 4.2 })],
      [0.35, move(1.1, 4, 5, 18, [2, 36, 38, 22], ENEMY_FRAME.hook, 1.2, { clip: 'slash', lunge: 2.6 })],
    ],
  },
  heavy: {
    sheet: 'heavy',
    name: 'BRUTE',
    jp: '巨漢',
    desc: '攻撃中はひるまない。体力が半分を切るまで掴めない。',
    big: true,
    hp: 120,
    atk: 11,
    def: 5,
    speed: [0.55, 0.65],
    hurtW: 30,
    hurtH: 72,
    score: 1200,
    credits: 30,
    stand: 38,
    range: 54,
    windup: 28,
    cool: [70, 120],
    poise: 46,
    grabBelow: 0.5,
    moves: [
      [0.6, move(1.3, 4, 6, 30, [4, 30, 44, 34], ENEMY_FRAME.hook, 2.8, { clip: 'hook', down: true, lunge: 1.6 })],
      [0.4, move(1.5, 5, 6, 36, [6, 8, 44, 32], ENEMY_FRAME.kick, 2.6, { clip: 'kick', down: true, lunge: 1, shake: [3, 6] })],
    ],
  },
  speed: {
    sheet: 'speed',
    name: 'RUNNER',
    jp: '俊敏型',
    desc: 'こちらの攻撃を飛び退いてかわす。飛び蹴りの着地が隙。',
    hp: 34,
    atk: 7,
    def: 1,
    speed: [1.5, 1.7],
    hurtW: 18,
    hurtH: 56,
    score: 800,
    credits: 20,
    stand: 56,
    range: 74,
    windup: 12,
    cool: [45, 90],
    evade: 0.35,
    moves: [
      [0.6, move(1.4, 1, 24, 0, [2, 6, 32, 30], ENEMY_FRAME.kick, 2.2, { clip: 'leap', down: true, leap: [2.9, 3] })],
      [0.4, move(0.9, 3, 4, 12, [5, 34, 28, 18], ENEMY_FRAME.jab, 1, { clip: 'jab', lunge: 4.6 })],
    ],
  },
};

export const BOSSES: Record<BossId, BossDef> = {
  bancho: {
    sheet: 'boss',
    name: 'BANCHO',
    jp: '番長',
    desc: '振り上げは大技の合図。振り終わりに殴り込め。',
    hp: 380,
    power: 9,
    def: 6,
    speed: 0.9,
    poise: 48,
    credits: 150,
    score: 10000,
    hurtW: 30,
    hurtH: 78,
    windup: 1,
    cool: [30, 70],
    guard: 0.18,
    moves: { kick: 35, swing: 35, slam: 30 },
  },
  yojimbo: {
    sheet: 'boss2',
    name: 'YOJIMBO',
    jp: '用心棒',
    desc: '二連撃の後に飛び退く。回転斬りは離れてやり過ごせ。',
    hp: 460,
    power: 10,
    def: 7,
    speed: 1.2,
    poise: 52,
    credits: 220,
    score: 14000,
    hurtW: 30,
    hurtH: 78,
    windup: 0.8,
    cool: [30, 60],
    guard: 0.22,
    backstep: 0.5,
    moves: { kick: 15, twin: 50, spin: 35 },
  },
  sosui: {
    sheet: 'boss3',
    name: 'SOSUI',
    jp: '組織の総帥',
    desc: '倒しても立ち上がる。地を走る衝撃波は跳ぶか奥行きでかわせ。',
    hp: 400,
    power: 10,
    def: 8,
    speed: 1,
    poise: 54,
    credits: 350,
    score: 20000,
    hurtW: 32,
    hurtH: 80,
    windup: 0.9,
    cool: [35, 65],
    guard: 0.25,
    moves: { kick: 25, swing: 35, slam: 40 },
    forms: 2,
    hp2: 420,
    power2: 12,
    speed2: 1.35,
    moves2: { twin: 35, spin: 20, quake: 45 },
  },
};

export const BOSS_ATTACKS = {
  swing: {
    clip: 'swing',
    mult: 1.4,
    startup: 2,
    active: 6,
    recovery: 26,
    box: box(-2, 22, 55, 42),
    frame: BOSS_FRAME.swing,
    kb: 2.6,
    down: true,
  },
  slam: {
    clip: 'slam',
    mult: 1.8,
    startup: 2,
    active: 6,
    recovery: 36,
    box: box(5, 0, 50, 65),
    frame: BOSS_FRAME.slam,
    kb: 2.2,
    down: true,
    shake: [4, 8],
  },
  kick: {
    clip: 'kick',
    mult: 1.1,
    startup: 4,
    active: 5,
    recovery: 20,
    box: box(8, 12, 36, 24),
    frame: BOSS_FRAME.kick,
    kb: 2,
  },
  charge: {
    clip: 'charge',
    mult: 1.3,
    startup: 0,
    active: 999,
    recovery: 0,
    box: box(-5, 10, 45, 56),
    frame: BOSS_FRAME.charge,
    kb: 3,
    down: true,
  },
  twin1: {
    clip: 'swing',
    mult: 0.8,
    startup: 2,
    active: 5,
    recovery: 9,
    box: box(-2, 22, 55, 42),
    frame: BOSS_FRAME.swing,
    kb: 0.8,
    lunge: 2.4,
  },
  twin2: {
    clip: 'slam',
    mult: 1.3,
    startup: 4,
    active: 6,
    recovery: 34,
    box: box(5, 0, 50, 65),
    frame: BOSS_FRAME.slam,
    kb: 2.6,
    down: true,
    lunge: 2.4,
    shake: [3, 6],
  },
  spin: {
    clip: 'spin',
    mult: 1.2,
    startup: 4,
    active: 24,
    recovery: 34,
    box: box(-52, 14, 104, 46),
    frame: BOSS_FRAME.swing,
    kb: 2.8,
    down: true,
    spin: true,
  },
  quake: {
    clip: 'quake',
    mult: 1.6,
    startup: 2,
    active: 6,
    recovery: 44,
    box: box(5, 0, 50, 65),
    frame: BOSS_FRAME.slam,
    kb: 2.4,
    down: true,
    shake: [4, 10],
    wave: true,
  },
} satisfies Record<string, Move>;

/** 大技の予備動作フレーム */
export const BOSS_WINDUP: Record<Exclude<BossMoveId, 'kick'>, number> = {
  swing: 20,
  slam: 26,
  twin: 20,
  spin: 26,
  quake: 32,
};

export const isBossId = (id: FoeId): id is BossId => id in BOSSES;

export interface CodexEntryDef {
  id: FoeId;
  jp: string;
  desc: string;
  hp: number;
  hp2?: number;
  atk: number;
  def: number;
  boss: boolean;
}

/** 図鑑の掲載順 */
export const CODEX: CodexEntryDef[] = [
  ...(Object.entries(ENEMIES) as [EnemyId, EnemyDef][]).map(([id, d]) => ({ id, ...d, boss: false })),
  ...(Object.entries(BOSSES) as [BossId, BossDef][]).map(([id, d]) => ({ id, ...d, atk: d.power, boss: true })),
];
