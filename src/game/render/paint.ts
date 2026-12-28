// 背景をコードで描くための共通の道具
import { VIEW_H } from '../config';
import { seededRandom } from './random';

type Ctx = CanvasRenderingContext2D;
export type Rnd = () => number;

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

export function poly(g: Ctx, fill: string | CanvasGradient, ...points: [number, number][]): void {
  g.fillStyle = fill;
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.fill();
}

export const pick = <T>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

/** 長時間露光の写真のような、光条の出る街灯の光 */
export function starburst(g: Ctx, x: number, y: number, r: number, color: string): void {
  glow(g, x, y, r, color, 0.6);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.translate(x, y);
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI / 7);
    const len = r * (i % 2 ? 0.62 : 0.95);
    const ray = g.createLinearGradient(0, 0, len, 0);
    ray.addColorStop(0, 'rgba(255,240,200,0.75)');
    ray.addColorStop(1, 'rgba(255,170,70,0)');
    poly(g, ray, [0, -0.35], [len, 0], [0, 0.35]);
  }
  g.restore();
}

/** 石や煉瓦の目地。1 個ずつ色を揺らす */
export function masonry(g: Ctx, x: number, y: number, w: number, h: number, bw: number, bh: number, rnd: Rnd): void {
  for (let row = 0; row * bh < h; row++) {
    const rowH = Math.min(bh, h - row * bh);
    for (let bx = row % 2 ? -bw / 2 : 0; bx < w; bx += bw) {
      const left = Math.max(0, bx);
      const width = Math.min(w, bx + bw) - left;
      rect(g, x + left, y + row * bh, width, rowH, rnd() < 0.5 ? `rgba(255,225,170,${rnd() * 0.13})` : `rgba(20,8,20,${rnd() * 0.22})`); // prettier-ignore
      rect(g, x + left, y + row * bh, 0.25, rowH, 'rgba(20,10,16,0.45)');
    }
    rect(g, x, y + row * bh, w, 0.25, 'rgba(20,10,16,0.45)');
  }
}

/** 窓の明かりが灯るビルの列 */
export function skyline(
  g: Ctx,
  w: number,
  seed: number,
  o: { base: number; min: number; max: number; body: string; edge: string; lights: string[]; density: number },
): void {
  const rnd = seededRandom(seed);
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 16 + rnd() * 26);
    const bh = o.min + rnd() * (o.max - o.min);
    const top = o.base - bh;
    rect(
      g,
      x,
      top,
      bw,
      bh,
      vertical(g, top, o.base, [
        [0, o.body],
        [1, o.edge],
      ]),
    );
    rect(g, x, top, bw, 0.5, 'rgba(255,255,255,0.1)');
    if (rnd() < 0.35) {
      const mast = x + bw / 2;
      rect(g, mast, top - 9, 0.5, 9, o.body);
      glow(g, mast, top - 9, 3, '#ff3040', 0.9);
    }
    for (let wy = top + 3; wy < o.base - 2; wy += 3.4) {
      for (let wx = x + 2; wx < x + bw - 2.4; wx += 2.9) {
        if (rnd() > o.density) continue;
        g.globalAlpha = 0.25 + rnd() * 0.6;
        rect(g, wx, wy, 1.5, 1.7, o.lights[Math.floor(rnd() * o.lights.length)]);
        g.globalAlpha = 1;
      }
    }
    x += bw + (rnd() < 0.3 ? 2 : 0);
  }
}

/** 遠近のついた路面の筋・ひび・水たまり */
export function asphalt(g: Ctx, w: number, seed: number, stops: [number, string][], puddle: string): void {
  const rnd = seededRandom(seed);
  const bottom = VIEW_H + BLEED;
  rect(g, 0, HORIZON, w, bottom - HORIZON, vertical(g, HORIZON, bottom, stops));
  for (let i = 0; i < w * 3.2; i++) {
    const depth = rnd();
    const y = HORIZON + 2 + depth * depth * (bottom - HORIZON);
    g.globalAlpha = 0.03 + rnd() * 0.07;
    rect(g, rnd() * (w - 5), y, 0.6 + depth * 3.4, 0.3 + depth * 0.5, rnd() < 0.5 ? '#fff' : '#000');
  }
  g.globalAlpha = 1;
  for (let i = 0; i < w / 48; i++) {
    const rx = 13 + rnd() * 20;
    const x = rx + rnd() * (w - rx * 2);
    const y = HORIZON + 16 + rnd() * 52;
    const ry = rx * 0.17;
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, puddle);
    grad.addColorStop(0.75, puddle);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    rect(g, -rx, -rx, rx * 2, rx * 2, grad);
    g.restore();
    rect(g, x - rx * 0.5, y - ry * 0.5, rx * 0.8, 0.35, 'rgba(255,255,255,0.22)');
  }
}
