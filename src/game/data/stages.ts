import type { SongId } from '../../engine/audio/songs';
import type { ThemeId } from '../../assets/manifest';
import type { ItemId } from '../config';
import { BOSSES, ENEMIES, isBossId, type BossId, type EnemyId, type FoeId } from './enemies';

export type Side = 'L' | 'R';
export interface Spawn {
  type: FoeId;
  side: Side;
  hp?: number;
  atk?: number;
}
export interface Wave {
  /** カメラがこの位置に来たら開始 */
  at?: number;
  boss?: boolean;
  /** 敵の強さの倍率（SURVIVAL 用） */
  scale?: number;
  groups: Spawn[][];
  /** ボスの HP が半分を切ったときの増援 */
  reinforcement?: Spawn[];
}
export type PropType = 'drum' | 'crate';
export interface PropSpawn {
  type: PropType;
  x: number;
  z: number;
  drop: ItemId;
}
export type StageNo = 1 | 2 | 3;
export interface StageBase {
  name: string;
  title: string;
  bg: ThemeId;
  bgm: SongId;
  length: number;
  waves: Wave[];
  props: PropSpawn[];
}
export interface StageDef extends StageBase {
  id: StageNo;
  /** 標準クリアタイム（秒） */
  par: number;
  survival?: false;
}
export interface SurvivalDef extends StageBase {
  id: 'survival';
  survival: true;
  wave(n: number): Wave;
}
export type AnyStage = StageDef | SurvivalDef;

const spawn = (type: FoeId, side: Side, extra: Partial<Spawn> = {}): Spawn => ({ type, side, ...extra });

const STAGE1: StageDef = {
  id: 1,
  name: 'STAGE 1',
  title: '小樽運河',
  bg: 'canal',
  bgm: 'bgm_stage',
  length: 1440,
  par: 300,
  waves: [
    {
      at: 180,
      groups: [
        [
          { type: 'grunt', side: 'R' },
          { type: 'grunt', side: 'R' },
        ],
        [
          { type: 'grunt', side: 'L' },
          { type: 'grunt', side: 'R', hp: 50 },
        ],
      ],
    },
    {
      at: 560,
      groups: [
        [
          { type: 'grunt', side: 'R' },
          { type: 'grunt', side: 'L' },
          { type: 'grunt', side: 'R' },
        ],
        [
          { type: 'grunt', side: 'R', hp: 56, atk: 7 },
          { type: 'knife', side: 'L' },
        ],
      ],
    },
    {
      at: 900,
      groups: [
        [
          { type: 'grunt', side: 'R' },
          { type: 'grunt', side: 'R' },
          { type: 'grunt', side: 'L' },
        ],
        [
          { type: 'grunt', side: 'L', hp: 60, atk: 8 },
          { type: 'knife', side: 'R' },
          { type: 'grunt', side: 'R' },
        ],
      ],
    },
    {
      at: 1120,
      boss: true,
      groups: [[{ type: 'bancho', side: 'R' }]],
      reinforcement: [
        { type: 'grunt', side: 'L' },
        { type: 'grunt', side: 'R' },
      ],
    },
  ],
  props: [
    { type: 'drum', x: 250, z: 118, drop: 'coin' },
    { type: 'crate', x: 420, z: 156, drop: 'pipe' },
    { type: 'drum', x: 700, z: 126, drop: 'nikuman' },
    { type: 'crate', x: 800, z: 160, drop: 'bills' },
    { type: 'drum', x: 1060, z: 120, drop: 'bokken' },
    { type: 'crate', x: 1180, z: 160, drop: 'ramen' },
  ],
};

export const STAGES: Record<StageNo, StageDef> = {
  1: STAGE1,
  2: {
    id: 2,
    name: 'STAGE 2',
    title: '小樽駅前',
    bg: 'station',
    bgm: 'bgm_stage',
    length: 1560,
    par: 330,
    waves: [
      {
        at: 180,
        groups: [
          [spawn('grunt', 'R'), spawn('speed', 'R')],
          [spawn('knife', 'L'), spawn('speed', 'R'), spawn('grunt', 'R')],
        ],
      },
      { at: 540, groups: [[spawn('heavy', 'R')], [spawn('knife', 'L'), spawn('knife', 'R'), spawn('grunt', 'R')]] },
      {
        at: 900,
        groups: [
          [spawn('speed', 'L'), spawn('speed', 'R'), spawn('grunt', 'R')],
          [spawn('heavy', 'R'), spawn('knife', 'L')],
        ],
      },
      {
        at: 1240,
        boss: true,
        groups: [[spawn('yojimbo', 'R')]],
        reinforcement: [spawn('speed', 'L'), spawn('knife', 'R')],
      },
    ],
    props: [
      { type: 'crate', x: 240, z: 118, drop: 'bokken' },
      { type: 'drum', x: 440, z: 158, drop: 'coin2' },
      { type: 'crate', x: 660, z: 122, drop: 'nikuman' },
      { type: 'drum', x: 800, z: 160, drop: 'pipe' },
      { type: 'crate', x: 1010, z: 120, drop: 'ramen' },
      { type: 'drum', x: 1180, z: 158, drop: 'bills' },
      { type: 'crate', x: 1330, z: 116, drop: 'nikuman' },
    ],
  },
  3: {
    id: 3,
    name: 'STAGE 3',
    title: '札幌 大通公園',
    bg: 'park',
    bgm: 'bgm_stage3',
    length: 1720,
    par: 390,
    waves: [
      {
        at: 180,
        groups: [
          [spawn('grunt', 'R'), spawn('knife', 'R'), spawn('speed', 'L')],
          [spawn('heavy', 'R'), spawn('grunt', 'L')],
        ],
      },
      {
        at: 520,
        groups: [
          [spawn('speed', 'R'), spawn('speed', 'L'), spawn('knife', 'R')],
          [spawn('knife', 'L'), spawn('knife', 'R'), spawn('grunt', 'R', { hp: 60, atk: 8 })],
        ],
      },
      {
        at: 860,
        groups: [
          [spawn('heavy', 'R'), spawn('speed', 'L')],
          [spawn('heavy', 'L'), spawn('grunt', 'R', { hp: 60, atk: 8 }), spawn('grunt', 'L', { hp: 60, atk: 8 })],
        ],
      },
      {
        at: 1160,
        groups: [
          [spawn('grunt', 'R', { hp: 60, atk: 8 }), spawn('knife', 'L'), spawn('speed', 'R')],
          [spawn('heavy', 'R'), spawn('knife', 'L'), spawn('speed', 'R')],
        ],
      },
      {
        at: 1400,
        boss: true,
        groups: [[spawn('sosui', 'R')]],
        reinforcement: [spawn('knife', 'L'), spawn('speed', 'R')],
      },
    ],
    props: [
      { type: 'drum', x: 250, z: 120, drop: 'pipe' },
      { type: 'crate', x: 430, z: 158, drop: 'bills' },
      { type: 'crate', x: 640, z: 120, drop: 'nikuman' },
      { type: 'drum', x: 780, z: 160, drop: 'coin2' },
      { type: 'crate', x: 980, z: 118, drop: 'bokken' },
      { type: 'drum', x: 1120, z: 158, drop: 'ramen' },
      { type: 'crate', x: 1290, z: 120, drop: 'nikuman' },
      { type: 'drum', x: 1480, z: 158, drop: 'star' },
      { type: 'crate', x: 1640, z: 116, drop: 'ramen' },
    ],
  },
};

const SURVIVAL_BOSSES: BossId[] = ['bancho', 'yojimbo', 'sosui'];
const survivalBoss = (n: number): BossId => SURVIVAL_BOSSES[(n / 5 - 1) % 3];

export const SURVIVAL: SurvivalDef = {
  id: 'survival',
  name: 'SURVIVAL',
  title: 'どこまで生き残れるか',
  bg: 'rooftop',
  bgm: 'bgm_stage3',
  length: 320,
  survival: true,
  waves: [],
  props: [],
  wave(n) {
    const scale = 1 + (n - 1) * 0.08;
    if (n % 5 === 0) {
      return {
        boss: true,
        scale: scale * 0.8,
        groups: [[spawn(survivalBoss(n), 'R')]],
        reinforcement: [spawn('grunt', 'L')],
      };
    }
    const pool: EnemyId[] = ['grunt', 'grunt', 'knife'];
    if (n > 2) pool.push('speed', 'knife');
    if (n > 5) pool.push('heavy');
    const count = Math.min(6, 2 + Math.floor(n / 2));
    const foes = Array.from({ length: count }, (_, i) =>
      spawn(pool[Math.floor(Math.random() * pool.length)], i % 2 ? 'L' : 'R'),
    );
    return { scale, groups: foes.length > 3 ? [foes.slice(0, 3), foes.slice(3)] : [foes] };
  },
};

/** 敵と小物をすべて倒したときの基準スコア。ランク計算で差し引く */
export function stageBaseScore(stage: StageDef): number {
  let total = stage.props.length * 300;
  for (const wave of stage.waves) {
    for (const s of [...wave.groups.flat(), ...(wave.reinforcement || [])]) {
      const def = isBossId(s.type) ? BOSSES[s.type] : ENEMIES[s.type];
      const hp2 = isBossId(s.type) ? BOSSES[s.type].hp2 || 0 : 0;
      total += (s.hp || def.hp) * 10 + hp2 * 10 + def.score;
    }
  }
  return total;
}

/** ステージに出る敵の種類。SURVIVAL のボスは、出番の 1 つ前のウェーブ（wave）から含める */
export function foeTypes(stage: AnyStage, wave = 0): FoeId[] {
  if (stage.survival) {
    const boss = [wave, wave + 1].filter((n) => n > 0 && n % 5 === 0).map(survivalBoss);
    return [...(Object.keys(ENEMIES) as EnemyId[]), ...boss];
  }
  const spawns = stage.waves.flatMap((w) => [...w.groups.flat(), ...(w.reinforcement || [])]);
  return [...new Set(spawns.map((s) => s.type))];
}
