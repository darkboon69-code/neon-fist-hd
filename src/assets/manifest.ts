// HD 素材の一覧。scripts/build_single_html.py が assets/ のシートから hd/<組>/<コマ名>.webp と cells.json を作る。
// 組のどれかが欠けていれば、そのキャラクターは既存スプライトで描く。
//   背景: hd/bg/<テーマ>_<far|mid|ground>.webp を置くと、その層だけが差し替わる（16:9。mid と ground は透過）
import cells from './hd/cells.json';
import ps2Cells from './ps2/cells.json';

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

/** PS2 画質の素材。scripts/ps2_assets.py が、コマのそろった組だけを書き出す（docs/ps2/03_SPEC.md 2 章） */
const PS2_FILES = import.meta.glob<string>(
  [
    './ps2/{player,awaken,grunt,knife,heavy,speed,bancho,yojimbo,sosui,fx}/*.webp',
    // 炎の技（L01〜L06）に替えて使わなくなった絵は、HTML に埋め込まない
    // ナイフが描かれていない飛び退きと、体の細い巨漢の起き上がりの絵も同じ
    '!./ps2/awaken/{kickA,kickB,kickC,kickD,tatsumaki,omniCharge,omniRush,omniFinish}*.webp',
    '!./ps2/knife/{retreat1,retreat3}.webp',
    '!./ps2/heavy/getup2.webp',
  ],
  { eager: true, query: '?inline', import: 'default' },
);
const RETIRED = /^(awaken\/(kick[A-D]|tatsumaki|omni[A-Z][a-z]+)\d|knife\/retreat[13]|heavy\/getup2)$/;
/** 技に重ねるエフェクト（覚醒の炎） */
export const FX_CELLS: (Omit<CellInfo, 'set'> & { set: 'fx' })[] = [];
export const PS2_CELLS: Partial<Record<CellSet, CellInfo[]>> = {};
for (const [key, info] of Object.entries(ps2Cells as Record<string, Pick<CellInfo, 'ax' | 'ay' | 'density'>>)) {
  const [set, name] = key.split('/');
  // 小物も同じ表に載っている
  if (set === 'props' || RETIRED.test(key)) continue;
  const url = PS2_FILES[`./ps2/${key}.webp`];
  if (set === 'fx') FX_CELLS.push({ set, name, url, ...info });
  else (PS2_CELLS[set as CellSet] ??= []).push({ set: set as CellSet, name, url, ...info });
}

export type ThemeId = 'canal' | 'station' | 'park' | 'rooftop';
export type LayerId = 'far' | 'mid' | 'ground';
export const LAYERS: LayerId[] = ['far', 'mid', 'ground'];
export const hdBackground = (theme: ThemeId, layer: LayerId): string | undefined => find(`bg/${theme}_${layer}`);

/** 拠点画面の立ち絵（reference/char_player_stand.png から切り抜いたもの） */
export const PORTRAIT_URL = find('player_portrait');
