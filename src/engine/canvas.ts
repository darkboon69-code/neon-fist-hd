// 描画先の canvas。論理座標（320×180）のまま描けるよう、解像度の倍率を変換行列に持たせる。
import { MAX_LEVEL, perf } from './perf';
import { settings } from './settings';
import { viewport } from './viewport';

const BASE_W = 320;
const BASE_H = 180;

const canvas = document.getElementById('game') as HTMLCanvasElement;
export const ctx = canvas.getContext('2d', { alpha: false })!;

/** 設定で選ばれた倍率。背景の焼き込みに使う。「最高」でも、メモリを抑えるため背景は「高画質」と同じ */
export const qualityScale = (): number => (settings.quality === 'standard' ? 3 : 4);

/** 画面に描く倍率。「最高」は、画面の実際のドット数を超えない範囲で上げる */
export function canvasScale(): number {
  if (settings.quality !== 'max') return qualityScale();
  return Math.min(6, Math.max(4, Math.ceil(viewport.scale * (window.devicePixelRatio || 1) - 0.1)));
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** 論理座標で描ける、倍率つきの作業用 canvas */
export function makeLayer(w: number, h: number, scale: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = makeCanvas(w * scale, h * scale);
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

export function beginFrame(): CanvasRenderingContext2D {
  // 演出を減らしても重い端末では、最後の手段として解像度を下げる
  // 「最高」のときは、まず「高画質」まで下げる
  const scale = perf.level === 0 ? 2 : perf.level < MAX_LEVEL ? qualityScale() : canvasScale();
  if (canvas.width !== BASE_W * scale) {
    canvas.width = BASE_W * scale;
    canvas.height = BASE_H * scale;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}
