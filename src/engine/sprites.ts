import { ATLAS, type PictureId, type SheetId } from '../assets/atlas';
import { HD_FOOT, hdFrame } from '../assets/manifest';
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
interface Frame {
  src: Source;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
  hd: boolean;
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

async function loadHdFrame(id: SheetId, index: number): Promise<Frame | null> {
  const hd = hdFrame(id, index);
  if (!hd) return null;
  try {
    const src = await loadImage(hd.url);
    const h = hd.size * (src.height / src.width);
    return {
      src,
      sx: 0,
      sy: 0,
      sw: src.width,
      sh: src.height,
      w: hd.size,
      h,
      ax: hd.size * HD_FOOT.x,
      ay: h * HD_FOOT.y,
      hd: true,
      tints: new Map(),
    };
  } catch {
    console.warn(`HD 素材を読み込めないため既存の絵を使います: ${id} ${index}`);
    return null;
  }
}

export async function loadSprites(): Promise<void> {
  const sheetJobs = (Object.keys(ATLAS.sheets) as SheetId[]).map(async (id) => {
    const def = ATLAS.sheets[id];
    const hd = await Promise.all(def.frames.map((_, i) => loadHdFrame(id, i)));
    const sheet = hd.every(Boolean) ? null : await loadLegacy(def.image);
    frames[id] = def.frames.map(
      (f, i) =>
        hd[i] ?? {
          src: sheet!,
          sx: f.x * UPSCALE,
          sy: f.y * UPSCALE,
          sw: f.w * UPSCALE,
          sh: f.h * UPSCALE,
          w: f.w,
          h: f.h,
          ax: f.ax,
          ay: f.ay,
          hd: false,
          tints: new Map(),
        },
    );
  });
  const pictureJobs = (Object.keys(ATLAS.pictures) as PictureId[]).map(async (id) => {
    pictures[id] = await loadLegacy(ATLAS.pictures[id].image);
  });
  await Promise.all([...sheetJobs, ...pictureJobs]);
}

export const isHdFrame = (id: SheetId, index: number): boolean => !!frames[id][index]?.hd;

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

export interface SpriteOptions {
  flip?: boolean;
  /** 指定すると単色のシルエットで描く */
  tint?: string;
  alpha?: number;
  /** 縦の拡大率。負の値で上下反転（路面の反射用） */
  scaleY?: number;
}

/** 足元の基準点を (x, y) に合わせてコマを描く */
export function drawSprite(
  g: CanvasRenderingContext2D,
  id: SheetId,
  index: number,
  x: number,
  y: number,
  { flip = false, tint, alpha = 1, scaleY = 1 }: SpriteOptions = {},
): void {
  const f = frames[id][index];
  if (!f) return;
  const transformed = flip || scaleY !== 1;
  const left = transformed ? -f.ax : x - f.ax;
  const top = transformed ? -f.ay : y - f.ay;
  if (alpha !== 1) g.globalAlpha = alpha;
  if (transformed) {
    g.save();
    g.translate(x, y);
    g.scale(flip ? -1 : 1, scaleY);
  }
  if (tint) g.drawImage(tinted(f, tint), left, top, f.w, f.h);
  else g.drawImage(f.src, f.sx, f.sy, f.sw, f.sh, left, top, f.w, f.h);
  if (transformed) g.restore();
  if (alpha !== 1) g.globalAlpha = 1;
}
