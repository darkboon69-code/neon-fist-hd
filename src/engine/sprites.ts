import { ATLAS, type FrameRect, type PictureId, type SheetId } from '../assets/atlas';

const IMAGE_URLS = import.meta.glob<string>('../assets/images/*.png', {
  eager: true,
  query: '?inline',
  import: 'default',
});

interface Sheet {
  img: HTMLImageElement;
  /** 被弾フラッシュ用の白塗り */
  white: HTMLCanvasElement;
  frames: FrameRect[];
  placeholder: boolean;
}
interface Picture {
  img: HTMLImageElement;
  url: string;
}

export const sheets = {} as Record<SheetId, Sheet>;
export const pictures = {} as Record<PictureId, Picture>;

function imageUrl(file: string): string {
  const url = IMAGE_URLS[`../assets/images/${file}`];
  if (!url) throw new Error(`asset missing: ${file}`);
  return url;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = url;
  });
}

function whiteSilhouette(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function loadSprites(): Promise<void> {
  const sheetJobs = Object.entries(ATLAS.sheets).map(async ([id, def]) => {
    const img = await loadImage(imageUrl(def.image));
    sheets[id as SheetId] = { img, white: whiteSilhouette(img), frames: def.frames, placeholder: def.placeholder };
  });
  const pictureJobs = Object.entries(ATLAS.pictures).map(async ([id, def]) => {
    const url = imageUrl(def.image);
    pictures[id as PictureId] = { img: await loadImage(url), url };
  });
  await Promise.all([...sheetJobs, ...pictureJobs]);
}

interface SpriteOptions {
  flip?: boolean;
  white?: boolean;
  alpha?: number;
}

/** 足元の基準点を (x, y) に合わせてコマを描く */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  id: SheetId,
  frame: number,
  x: number,
  y: number,
  { flip = false, white = false, alpha = 1 }: SpriteOptions = {},
): void {
  const sheet = sheets[id];
  const f = sheet.frames[frame];
  if (!f) return;
  const src = white ? sheet.white : sheet.img;
  const px = Math.round(x);
  const top = Math.round(y) - f.ay;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save();
    ctx.translate(px, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, f.x, f.y, f.w, f.h, -f.ax, top, f.w, f.h);
    ctx.restore();
  } else ctx.drawImage(src, f.x, f.y, f.w, f.h, px - f.ax, top, f.w, f.h);
  if (alpha !== 1) ctx.globalAlpha = 1;
}
