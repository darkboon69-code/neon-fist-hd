// 覚醒の技にまとわせる炎。Gemini 製の黒背景の素材（scripts/ps2_assets.py の do_fx）を、
// 主人公の後ろに濃く、手前に加算合成で薄く重ねる。素材がなければ何も描かず、今までの軌跡に任せる。
import { drawFrame, fxFrame } from '../../engine/sprites';
import { CHAR_SIZE } from '../config';
import type { Attack } from '../entities/fighter';
import type { Player } from '../entities/player';

type Ctx = CanvasRenderingContext2D;

interface FlameSpec {
  name: string;
  /** 使うコマの番号（1 から）と、それぞれを見せる長さ */
  from?: number;
  holds: number[];
  /** 技が続く間、くり返す */
  loop?: boolean;
  /** コマの中心の位置（足元から前へ・上へ）と拡大率 */
  x: number;
  y: number;
  scale: number;
  /** 主人公の手前に重ねる濃さ */
  front: number;
  /** 横に寝た輪。手前には、輪の手前側（下半分）だけを重ねる */
  near?: boolean;
  /** 技の何フレーム目から出すか */
  at: number;
  /** 後から出る分の遅れ */
  delay?: number;
  /** 出した場所に残る */
  stay?: boolean;
}

const eight = (hold: number): number[] => Array<number>(8).fill(hold);
/** 炎の素材で、足元の高さはコマの中心から下へこれだけ離れている（拡大率 1 のとき） */
const GROUND = 44;
/** 輪の炎の、奥側と手前側の境目（コマの中心から下へ） */
const NEAR = 4;
const WHIRL: FlameSpec = { name: 'fireWhirl', holds: eight(2), loop: true, x: 0, y: 42, scale: 1.35, front: 0.35, at: 2 };

const SPECS: Record<string, FlameSpec[]> = {
  firePunch: [{ name: 'fireStrike', from: 2, holds: [3, 5, 5], x: 20, y: 56, scale: 1.15, front: 0.4, at: 2 }],
  fireHigh: [{ name: 'fireStrike', from: 5, holds: [1, 2, 7, 6], x: 12, y: 40, scale: 1.05, front: 0.5, at: 3 }],
  fireBack: [{ name: 'fireRing', holds: [2, 2, 2, 2, 5, 4, 3, 3], x: 0, y: 50, scale: 1.35, front: 1, near: true, at: 3 }],
  shoryuken: [{ name: 'fireDragon', holds: [2, 2, 3, 5, 8, 4, 4, 4], x: 4, y: GROUND * 1.3, scale: 1.3, front: 0.18, at: 3 }],
  tatsumaki: [WHIRL],
  special: [WHIRL],
  ultRush: [{ name: 'fireBarrage', holds: eight(2), loop: true, x: 4, y: 46, scale: 1.5, front: 0.45, at: 12 }],
  ultFinish: [
    { name: 'fireBlast', holds: [2, 2, 4, 5, 9, 5, 5, 5], x: 14, y: GROUND * 1.5, scale: 1.5, front: 0.25, at: 21, stay: true },
    ...[-1, 1].map((side) => ({
      name: 'fireDragon',
      holds: [2, 2, 3, 5, 9, 5, 4, 4],
      x: 14 + side * 84,
      y: GROUND * 1.1,
      scale: 1.1,
      front: 0.6,
      at: 21,
      delay: 7,
      stay: true,
    })),
  ],
};

interface Flame {
  spec: FlameSpec;
  owner: Player;
  attack: Attack;
  x: number;
  y: number;
  face: number;
  t: number;
}

const total = (holds: number[]): number => holds.reduce((a, b) => a + b, 0);

export class Flames {
  private list: Flame[] = [];
  private lit = new WeakSet<Attack>();

  /** 技が始まっていれば炎を出し、全体を 1 フレーム進める。出した瞬間だけ true */
  update(p: Player): boolean {
    for (const f of this.list) {
      f.t++;
      if (f.spec.stay) continue;
      f.x = p.x;
      f.y = p.z - p.y;
    }
    this.list = this.list.filter((f) => (f.spec.loop ? p.attack === f.attack : f.t < total(f.spec.holds)));
    const { attack } = p;
    const specs = attack && p.awakened && !p.swinging ? SPECS[attack.name] : undefined;
    if (!attack || !specs || this.lit.has(attack) || attack.t < specs[0].at || !fxFrame(`${specs[0].name}1`)) return false;
    this.lit.add(attack);
    // 次の段の炎を見やすくするため、前の段の炎は消す
    this.list = this.list.filter((f) => f.spec.stay);
    for (const spec of specs) {
      this.list.push({ spec, owner: p, attack, x: p.x, y: p.z - p.y, face: p.aim, t: -(spec.delay ?? 0) });
    }
    return true;
  }

  /** この技の炎を、素材で描いているか */
  covers(attack: Attack | null): boolean {
    return !!attack && this.lit.has(attack);
  }

  draw(g: Ctx, front: boolean): void {
    for (const { spec, x, y, face, t } of this.list) {
      if (t < 0) continue;
      const frame = fxFrame(`${spec.name}${(spec.from ?? 1) + frameAt(spec, t)}`);
      if (!frame) continue;
      const k = spec.scale * CHAR_SIZE;
      const at = [x + face * spec.x * CHAR_SIZE, y - spec.y * CHAR_SIZE] as const;
      const options = { flip: face < 0, sx: k, sy: k, alpha: front ? spec.front : 1 };
      if (!front || !spec.near) {
        drawFrame(g, frame, ...at, options);
        continue;
      }
      g.save();
      g.beginPath();
      g.rect(at[0] - 120 * k, at[1] + NEAR * k, 240 * k, 120 * k);
      g.clip();
      g.globalCompositeOperation = 'source-over';
      drawFrame(g, frame, ...at, options);
      g.restore();
    }
  }
}

function frameAt({ holds, loop }: FlameSpec, t: number): number {
  let rest = loop ? t % total(holds) : t;
  const i = holds.findIndex((hold) => (rest -= hold) < 0);
  return i < 0 ? holds.length - 1 : i;
}
