// 進行データ・ランク評価・実績・強化の購入
import { SKILLS, UPGRADES, type SkillId, type UpgradeId } from './config';
import { CODEX, type FoeId } from './data/enemies';
import { STAGES, stageBaseScore, type StageNo } from './data/stages';
import type { StageResult } from './world';

export const SCHEMA_VERSION = 1;

export type Rank = 'S' | 'A' | 'B' | 'C';
const RANK_ORDER = 'SABC';
export const isRank = (v: string): v is Rank => v.length === 1 && RANK_ORDER.includes(v);

export interface CodexRecord {
  seen: boolean;
  kills: number;
}
export interface BestRecord {
  score: number;
  rank: Rank;
}

/** セーブデータの本体。現行版と互換のため、項目名と構造を変えないこと */
export interface Progress {
  schemaVersion: number;
  savedAt: number;
  credits: number;
  /** 0 始まりの強化段階（表示は +1） */
  upgrades: Record<UpgradeId, number>;
  skills: Record<SkillId, boolean>;
  flags: {
    flag_stage2_unlock: boolean;
    flag_stage3_unlock: boolean;
    flag_game_clear: boolean;
    flag_secret_end: boolean;
    flag_survival_unlock: boolean;
  };
  best: Partial<Record<StageNo, BestRecord>>;
  /** 今の周回でコンティニューした回数（隠しエンディングの条件） */
  runContinues: number;
  codex: Partial<Record<FoeId, CodexRecord>>;
  achievements: Record<string, boolean>;
  stats: { kills: number; maxCombo: number; throws: number; continues: number; playFrames: number };
  survival: { bestWave: number; bestScore: number };
}

export const newProgress = (): Progress => ({
  schemaVersion: SCHEMA_VERSION,
  savedAt: 0,
  credits: 0,
  upgrades: { hp: 0, atk: 0, sp: 0 },
  skills: { airSpin: false, rise: false, bigThrow: false },
  flags: {
    flag_stage2_unlock: false,
    flag_stage3_unlock: false,
    flag_game_clear: false,
    flag_secret_end: false,
    flag_survival_unlock: false,
  },
  best: {},
  runContinues: 0,
  codex: {},
  achievements: {},
  stats: { kills: 0, maxCombo: 0, throws: 0, continues: 0, playFrames: 0 },
  survival: { bestWave: 0, bestScore: 0 },
});

const betterRank = (a: Rank, b?: Rank): Rank => (!b || RANK_ORDER.indexOf(a) < RANK_ORDER.indexOf(b) ? a : b);
const countSRanks = (p: Progress) => Object.values(p.best).filter((b) => b.rank === 'S').length;

export function isStageUnlocked(p: Progress, stage: StageNo): boolean {
  if (stage === 1) return true;
  return stage === 2 ? p.flags.flag_stage2_unlock : p.flags.flag_stage3_unlock;
}

export interface Evaluation {
  rank: Rank | '-';
  sec: number;
  clearBonus: number;
  /** クリア報酬を含む獲得クレジット */
  credits: number;
}

export function evaluate(result: StageResult): Evaluation {
  const sec = result.frames / 60;
  if (!result.cleared || result.stageId === 'survival') {
    return { rank: '-', sec, clearBonus: 0, credits: result.credits };
  }
  const stage = STAGES[result.stageId];
  const points =
    result.score -
    stageBaseScore(stage) * (result.hard ? 1.3 : 1) +
    Math.round(result.hpRatio * 5000) +
    (result.livesLost === 0 ? 5000 : 0) +
    Math.max(0, Math.min(6000, Math.round((stage.par - sec) * 30))) +
    Math.min(4000, result.maxCombo * 150);

  let rank: Rank = points >= 12500 ? 'S' : points >= 8000 ? 'A' : points >= 3500 ? 'B' : 'C';
  if (rank === 'S' && result.livesLost > 0) rank = 'A';
  if (rank === 'A' && result.livesLost > 1) rank = 'B';
  const clearBonus = Math.round({ S: 400, A: 280, B: 180, C: 120 }[rank] * (1 + (result.stageId - 1) * 0.25));
  return { rank, sec, clearBonus, credits: result.credits + clearBonus };
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  test(p: Progress): boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', name: '商店街の掃除屋', desc: 'Stage 1 をクリア', test: (p) => p.flags.flag_stage2_unlock },
  { id: 'clear', name: '紅蓮街の夜明け', desc: 'Stage 3 をクリア', test: (p) => p.flags.flag_game_clear },
  { id: 'secret', name: '真の決着', desc: 'シークレットエンディングに到達', test: (p) => p.flags.flag_secret_end },
  { id: 'rankS', name: '伝説の拳', desc: '全ステージで S ランク', test: (p) => countSRanks(p) >= 3 },
  { id: 'combo', name: '止まらない拳', desc: '15 ヒット以上のコンボ', test: (p) => p.stats.maxCombo >= 15 },
  { id: 'throw', name: '投げの達人', desc: '敵を累計 30 回投げる', test: (p) => p.stats.throws >= 30 },
  { id: 'kills', name: '百人斬り', desc: '累計 100 体を撃破', test: (p) => p.stats.kills >= 100 },
  {
    id: 'codex',
    name: '街の生き字引',
    desc: '敵図鑑をすべて埋める',
    test: (p) => CODEX.every((e) => (p.codex[e.id]?.kills ?? 0) > 0),
  },
  {
    id: 'max',
    name: '鍛え抜いた体',
    desc: '強化と新アクションをすべて取得',
    test: (p) =>
      (Object.keys(UPGRADES) as UpgradeId[]).every((id) => p.upgrades[id] >= UPGRADES[id].costs.length) &&
      (Object.keys(SKILLS) as SkillId[]).every((id) => p.skills[id]),
  },
  { id: 'surv', name: '不屈', desc: 'サバイバルでウェーブ 10 に到達', test: (p) => p.survival.bestWave >= 10 },
];

/** 条件を満たした未解除の実績を解除して返す */
function unlockAchievements(p: Progress): Achievement[] {
  const unlocked = ACHIEVEMENTS.filter((a) => !p.achievements[a.id] && a.test(p));
  for (const a of unlocked) p.achievements[a.id] = true;
  return unlocked;
}

export type EndingId = 'normal' | 'secret';

/** ステージの結果を進行データに反映する */
export function applyResult(
  p: Progress,
  result: StageResult,
  ev: Evaluation,
): { ending: EndingId | null; achievements: Achievement[] } {
  p.credits += ev.credits;
  for (const [id, record] of Object.entries(result.codex) as [FoeId, CodexRecord][]) {
    const total = (p.codex[id] ??= { seen: false, kills: 0 });
    total.seen = total.seen || record.seen;
    total.kills += record.kills;
  }
  p.stats.kills += result.kills;
  p.stats.throws += result.throws;
  p.stats.playFrames += result.frames;
  p.stats.maxCombo = Math.max(p.stats.maxCombo, result.maxCombo);
  if (result.survivalWave) {
    p.survival.bestWave = Math.max(p.survival.bestWave, result.survivalWave);
    p.survival.bestScore = Math.max(p.survival.bestScore, result.score);
  }

  let ending: EndingId | null = null;
  if (result.cleared && result.stageId !== 'survival' && ev.rank !== '-') {
    const best = p.best[result.stageId];
    p.best[result.stageId] = { score: Math.max(result.score, best?.score ?? 0), rank: betterRank(ev.rank, best?.rank) };
    if (result.stageId === 1) p.flags.flag_stage2_unlock = true;
    else if (result.stageId === 2) p.flags.flag_stage3_unlock = true;
    else {
      // ノーコンティニュー、または 2 ステージ以上で S ランクなら隠しエンディング
      const secret = p.runContinues === 0 || countSRanks(p) >= 2;
      p.flags.flag_game_clear = p.flags.flag_survival_unlock = true;
      if (secret) p.flags.flag_secret_end = true;
      ending = secret ? 'secret' : 'normal';
    }
  }
  return { ending, achievements: unlockAchievements(p) };
}

export function buyUpgrade(p: Progress, id: UpgradeId): boolean {
  const cost: number | undefined = UPGRADES[id].costs[p.upgrades[id]];
  if (cost === undefined || p.credits < cost) return false;
  p.credits -= cost;
  p.upgrades[id]++;
  unlockAchievements(p);
  return true;
}

export function buySkill(p: Progress, id: SkillId): boolean {
  if (p.skills[id] || p.credits < SKILLS[id].cost) return false;
  p.credits -= SKILLS[id].cost;
  p.skills[id] = true;
  unlockAchievements(p);
  return true;
}
