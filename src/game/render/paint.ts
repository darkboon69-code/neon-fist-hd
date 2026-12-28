// 背景をコードで描くための共通の道具
type Ctx = CanvasRenderingContext2D;

/** 壁と地面の境目の高さ */
export const HORIZON = 103;
/** 揺れで端が見えないよう、上下に余分に描く幅 */
export const BLEED = 6;

export function vertical(g: Ctx, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  return grad;
}

export function rect(g: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

export function glow(g: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  rect(g, x - r, y - r, r * 2, r * 2, grad);
  g.restore();
}
