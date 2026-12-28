import { ATLAS, type PictureId, type SheetId } from '../assets/atlas';
import { CELLS, type CellSet } from '../assets/manifest';
import { makeCanvas } from './canvas';
import { upscale } from './upscale';

const IMAGE_URLS = import.meta.glob<string>('../assets/images/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
});
const UPSCALE = 3;
/** 単色シルエットの密度。ぼかして使うため本体より粗くてよい */
const TINT_SCALE = 2;

type Source = HTMLImageElement | HTMLCanvasElement;

/** 1 コマ。w/h/ax/ay は論理座標、sx〜sh は元画像の切り出し範囲 */
export interface Frame {
  src: Source;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
  tints: Map<string, HTMLCanvasElement>;
}

const frames = {} as Record<SheetId, Frame[]>;
export const pictures = {} as Record<PictureId, HTMLCanvasElement>;

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = url;
  });
}

async function loadLegacy(file: string): Promise<HTMLCanvasElement> {
  const url = IMAGE_URLS[`../assets/images/${file}`];
  if (!url) throw new Error(`asset missing: ${file}`);
  return upscale(await loadImage(url), UPSCALE);
}

/** HD のコマ。1 枚でも欠けた組は使わず、既存スプライトに任せる */
const cellSets: Partial<Record<CellSet, Record<string, Frame>>> = {};

async function loadCells(): Promise<void> {
  const broken = new Set<CellSet>();
  await Promise.all(
    CELLS.map(async ({ set, name, url, ax, ay, density }) => {
      try {
        if (!url) throw new Error('missing');
        const src = await loadImage(url);
        const { width: sw, height: sh } = src;
        const size = { w: sw / density, h: sh / density, ax: ax / density, ay: ay / density };
        (cellSets[set] ??= {})[name] = { src, sx: 0, sy: 0, sw, sh, ...size, tints: new Map() };
      } catch {
        broken.add(set);
        console.warn(`HD 素材を読み込めないため既存の絵を使います: ${set}/${name}`);
      }
    }),
  );
  for (const set of broken) delete cellSets[set];
}

export const hasCells = (set: CellSet): boolean => !!cellSets[set];
export const cell = (set: CellSet, name: string): Frame | undefined => cellSets[set]?.[name];
export const legacyFrame = (id: SheetId, index: number): Frame | undefined => frames[id][index];

export async function loadSprites(): Promise<void> {
  const sheetJobs = (Object.keys(ATLAS.sheets) as SheetId[]).map(async (id) => {
    const def = ATLAS.sheets[id];
    const src = await loadLegacy(def.image);
    frames[id] = def.frames.map((f) => ({
      src,
      sx: f.x * UPSCALE,
      sy: f.y * UPSCALE,
      sw: f.w * UPSCALE,
      sh: f.h * UPSCALE,
      w: f.w,
      h: f.h,
      ax: f.ax,
      ay: f.ay,
      tints: new Map(),
    }));
  });
  const pictureJobs = (Object.keys(ATLAS.pictures) as PictureId[]).map(async (id) => {
    pictures[id] = await loadLegacy(ATLAS.pictures[id].image);
  });
  await Promise.all([loadCells(), ...sheetJobs, ...pictureJobs]);
}

/** 指定色で塗りつぶしたシルエット */
function tinted(f: Frame, color: string): HTMLCanvasElement {
  let canvas = f.tints.get(color);
  if (!canvas) {
    canvas = makeCanvas(f.w * TINT_SCALE, f.h * TINT_SCALE);
    const g = canvas.getContext('2d')!;
    g.drawImage(f.src, f.sx, f.sy, f.sw, f.sh, 0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, canvas.width, canvas.height);
    f.tints.set(color, canvas);
  }
  return canvas;
}

export interface DrawOptions {
  flip?: boolean;
  /** 指定すると単色のシルエットで描く */
  tint?: string;
  alpha?: number;
  /** 足元を中心にした傾き（右向きのとき時計回り）と伸び縮み。sy を負にすると上下反転 */
  rot?: number;
  sx?: number;
  sy?: number;
}

/** 足元の基準点を (x, y) に合わせてコマを描く */
export function drawFrame(
  g: CanvasRenderingContext2D,
  f: Frame,
  x: number,
  y: number,
  { flip = false, tint, alpha = 1, rot = 0, sx = 1, sy = 1 }: DrawOptions = {},
): void {
  if (alpha !== 1) g.globalAlpha = alpha;
  const transformed = flip || rot !== 0 || sx !== 1 || sy !== 1;
  if (transformed) {
    g.save();
    g.translate(x, y);
    g.scale(flip ? -sx : sx, sy);
    if (rot) g.rotate(rot);
  }
  const left = transformed ? -f.ax : x - f.ax;
  const top = transformed ? -f.ay : y - f.ay;
  if (tint) g.drawImage(tinted(f, tint), left, top, f.w, f.h);
  else g.drawImage(f.src, f.sx, f.sy, f.sw, f.sh, left, top, f.w, f.h);
  if (transformed) g.restore();
  if (alpha !== 1) g.globalAlpha = 1;
}

export function drawSprite(
  g: CanvasRenderingContext2D,
  id: SheetId,
  index: number,
  x: number,
  y: number,
  options?: DrawOptions,
): void {
  const f = frames[id][index];
  if (f) drawFrame(g, f, x, y, options);
}
