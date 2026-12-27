// HD 素材の一覧。ファイルを決められた名前で置いてビルドすると、そのコマ・その層だけが差し替わる。
// 置かれていないものは undefined になり、既存スプライトやコードで描いた背景が使われる。
//   キャラクター: hd/<フォルダ>/<コマ名>.webp   正方形・透過・右向き。足元の中心を (50%, 93.75%) に合わせる
//   背景:         hd/bg/<テーマ>_<far|mid|ground>.webp   16:9。mid と ground は透過
import type { SheetId } from './atlas';

const FILES = import.meta.glob<string>('./hd/**/*.{webp,png}', { eager: true, query: '?inline', import: 'default' });

const find = (name: string): string | undefined => FILES[`./hd/${name}.webp`] ?? FILES[`./hd/${name}.png`];

/** コマの中での足元の位置（画像の幅・高さに対する割合） */
export const HD_FOOT = { x: 0.5, y: 0.9375 };

interface HdSheet {
  dir: string;
  /** 1 コマの一辺が論理座標でいくつに当たるか。256px のコマなら 85 で 3 倍密度になる */
  size: number;
  /** 既存アトラスのコマ番号順に並べた HD のコマ名 */
  frames: string[];
}

const ENEMY_FRAMES = 'idle1 walk1 walk2 approach jab hook kick windup guard stun hurt down'.split(' ');
const BOSS_FRAMES = 'idle1 walk1 walk2 charge raise swing slam kick taunt guard hurt down'.split(' ');

const HD_SHEETS: Partial<Record<SheetId, HdSheet>> = {
  player: {
    dir: 'player',
    size: 85,
    frames: 'idle1 walk1 walk3 dash jab straight upper jumpKick specialRush grab hurt down'.split(' '),
  },
  grunt: { dir: 'grunt', size: 85, frames: ENEMY_FRAMES },
  knife: { dir: 'knife', size: 85, frames: ENEMY_FRAMES },
  heavy: { dir: 'heavy', size: 106, frames: ENEMY_FRAMES },
  speed: { dir: 'speed', size: 85, frames: ENEMY_FRAMES },
  boss: { dir: 'bancho', size: 106, frames: BOSS_FRAMES },
  boss2: { dir: 'yojimbo', size: 106, frames: BOSS_FRAMES },
  boss3: { dir: 'sosui', size: 106, frames: BOSS_FRAMES },
};

export function hdFrame(sheet: SheetId, frame: number): { url: string; size: number } | undefined {
  const def = HD_SHEETS[sheet];
  const url = def && find(`${def.dir}/${def.frames[frame]}`);
  return url ? { url, size: def.size } : undefined;
}

export type ThemeId = 'arcade' | 'harbor' | 'rooftop';
export type LayerId = 'far' | 'mid' | 'ground';
export const LAYERS: LayerId[] = ['far', 'mid', 'ground'];
export const hdBackground = (theme: ThemeId, layer: LayerId): string | undefined => find(`bg/${theme}_${layer}`);

/** 拠点画面の立ち絵（reference/char_player_stand.png から切り抜いたもの） */
export const PORTRAIT_URL = find('player_portrait');
