// HD 素材の一覧。scripts/build_single_html.py が assets/ のシートから hd/<組>/<コマ名>.webp と cells.json を作る。
// 組のどれかが欠けていれば、そのキャラクターは既存スプライトで描く。
//   背景: hd/bg/<テーマ>_<far|mid|ground>.webp を置くと、その層だけが差し替わる（16:9。mid と ground は透過）
import cells from './hd/cells.json';

const FILES = import.meta.glob<string>('./hd/**/*.{webp,png}', { eager: true, query: '?inline', import: 'default' });

const find = (name: string): string | undefined => FILES[`./hd/${name}.webp`] ?? FILES[`./hd/${name}.png`];

export type CellSet = 'player' | 'awaken' | 'grunt' | 'knife' | 'heavy' | 'speed' | 'bancho' | 'yojimbo' | 'sosui';
export interface CellInfo {
  set: CellSet;
  name: string;
  /** ファイルがなければ undefined */
  url: string | undefined;
  /** 足元の基準点（画像のピクセル） */
  ax: number;
  ay: number;
  /** 論理座標 1 あたりのピクセル数 */
  density: number;
}
export const CELLS: CellInfo[] = Object.entries(cells).map(([key, info]) => {
  const [set, name] = key.split('/');
  return { set: set as CellSet, name, url: find(key), ...info };
});

export type ThemeId = 'canal' | 'station' | 'park' | 'rooftop';
export type LayerId = 'far' | 'mid' | 'ground';
export const LAYERS: LayerId[] = ['far', 'mid', 'ground'];
export const hdBackground = (theme: ThemeId, layer: LayerId): string | undefined => find(`bg/${theme}_${layer}`);

/** 拠点画面の立ち絵（reference/char_player_stand.png から切り抜いたもの） */
export const PORTRAIT_URL = find('player_portrait');
