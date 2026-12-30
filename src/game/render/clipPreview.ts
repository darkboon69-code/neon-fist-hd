// scripts/preview-clips.mjs 用: 全クリップを、ゲームと同じ時間割りで 1 つずつ取り出す
import { PS2_CELLS, type CellSet } from '../../assets/manifest';
import { drawFrame, ps2Frames, usePs2Sets } from '../../engine/sprites';
import { PLAYER, PLAYER_MOVES } from '../config';
import { BOSS_ATTACKS, BOSS_WINDUP, BOSSES, ENEMIES, isBossId } from '../data/enemies';
import { CLIPS, frameIndex, type Timing } from './clips';

interface Shot {
  name: string;
  /** 1 回分のフレーム数 */
  length: number;
  frames: string[];
}

const KICK_OF: Record<string, keyof typeof PLAYER_MOVES> = {
  kickA: 'jab',
  kickB: 'straight',
  kickC: 'highKick',
  kickD: 'backKick',
  pipeSwing: 'straight',
  bokkenSwing: 'straight',
  omniFinish: 'rushFinish',
};

/** 技の判定の時間と、その前の予備動作の長さ */
function timing(set: CellSet, name: string): [Timing, number] {
  if (set === 'player' || set === 'awaken') return [PLAYER_MOVES[KICK_OF[name] ?? (name as keyof typeof PLAYER_MOVES)], 0]; // prettier-ignore
  if (isBossId(set)) {
    const id = name as keyof typeof BOSS_ATTACKS;
    const windup = id in BOSS_WINDUP ? BOSS_WINDUP[id as keyof typeof BOSS_WINDUP] * BOSSES[set].windup : 0;
    return [BOSS_ATTACKS[id], Math.round(windup)];
  }
  const { moves, windup } = ENEMIES[set];
  return [moves.find(([, move]) => move.clip === name)![1], windup];
}

function speedOf(set: CellSet, name: string): number {
  if (set === 'player' || set === 'awaken') return name === 'dash' ? PLAYER.dashX : PLAYER.spdX;
  return isBossId(set) ? BOSSES[set].speed : ENEMIES[set].speed[0];
}

function shots(set: CellSet): Shot[] {
  const have = ps2Frames(set) ?? {};
  return Object.entries(CLIPS[set])
    .filter(([, clip]) => clip.frames.every((name) => have[name]))
    .map(([name, clip]) => {
      let length = 60;
      let at = (t: number) => frameIndex(clip, { t });
      if (clip.kind === 'loop') length = clip.hold * clip.frames.length;
      else if (clip.kind === 'once') length = clip.holds.reduce((a, b) => a + b, 0);
      else if (clip.kind === 'stride') {
        const speed = speedOf(set, name);
        length = Math.round(clip.length / speed);
        at = (t) => frameIndex(clip, { odo: t * speed });
      } else {
        const [move, windup] = timing(set, name);
        length = windup + move.startup + move.active + move.recovery;
        at = (t) => frameIndex(clip, { t: t - windup, move });
      }
      return { name, length, frames: Array.from({ length: Math.ceil(length) }, (_, t) => clip.frames[at(t)]) };
    });
}

export const clipPreview = {
  sets: (): CellSet[] => Object.keys(PS2_CELLS) as CellSet[],
  open: (sets: CellSet[]): Promise<void> => usePs2Sets(sets),
  shots,
  /** scripts/verify-moves.mjs が、素材なしでコマ割りだけを調べるために使う */
  clips: CLIPS,
  frameIndex,
  draw(g: CanvasRenderingContext2D, set: CellSet, name: string, x: number, y: number): void {
    const frame = ps2Frames(set)?.[name];
    if (frame) drawFrame(g, frame, x, y);
  },
};
