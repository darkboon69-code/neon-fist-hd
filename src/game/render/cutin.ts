// 必殺技・覚醒の瞬間に挟むカットイン。暗転と集中線の上に、主人公の上半身を大きく流す。
import { cell, drawFrame, legacyFrame } from '../../engine/sprites';
import { PLAYER_FRAME, SPECIAL_NAMES, VIEW_H, VIEW_W } from '../config';
import type { Cutin } from '../world';
import { seededRandom } from './random';

type Ctx = CanvasRenderingContext2D;

const STYLE = {
  rush: { cells: ['player', 'omniCharge'], text: SPECIAL_NAMES.rush, color: '#ffb43a', deep: '#a01828' },
  ultimate: {
    cells: ['awaken', 'awakenSuperFinisher'],
    text: SPECIAL_NAMES.ultimate,
    color: '#ffe070',
    deep: '#d01018',
  },
  awaken: { cells: ['awaken', 'awakenTransform'], text: '覚　醒', color: '#ff7a3a', deep: '#b00820' },
} as const;

const JP = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** 画面の中心へ向かう集中線 */
export function drawFocusLines(g: Ctx, seed: number, alpha: number, color: string, x: number, y: number): void {
  const rnd = seededRandom(seed);
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const inner = 74 + rnd() * 60;
    const half = 0.006 + rnd() * 0.016;
    g.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner * 0.7);
    g.lineTo(x + Math.cos(a - half) * 260, y + Math.sin(a - half) * 260);
    g.lineTo(x + Math.cos(a + half) * 260, y + Math.sin(a + half) * 260);
  }
  g.fill();
  g.restore();
}

export function drawCutin(g: Ctx, { kind, t, life }: Cutin): void {
  const style = STYLE[kind];
  const k = Math.min(1, t / 5);
  const out = Math.max(0, (t - life + 5) / 5);
  const half = 46 * (1 - (1 - k) ** 3) * (1 - out);
  const mid = VIEW_H / 2;

  g.fillStyle = `rgba(4,0,10,${0.72 * k * (1 - out)})`;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  drawFocusLines(g, t >> 1, 0.5 * k, '#fff', VIEW_W / 2, mid);
  if (half < 1) return;

  g.save();
  g.beginPath();
  g.moveTo(0, mid - half + 7);
  g.lineTo(VIEW_W, mid - half - 7);
  g.lineTo(VIEW_W, mid + half - 7);
  g.lineTo(0, mid + half + 7);
  g.closePath();
  g.clip();
  const band = g.createLinearGradient(0, 0, VIEW_W, 0);
  band.addColorStop(0, '#16040e');
  band.addColorStop(0.45, style.deep);
  band.addColorStop(1, '#1c0410');
  g.fillStyle = band;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const rnd = seededRandom(7 + (t >> 1));
  g.fillStyle = style.color;
  for (let i = 0; i < 22; i++) {
    g.globalAlpha = 0.12 + rnd() * 0.3;
    g.fillRect(rnd() * VIEW_W - 60, mid - 60 + rnd() * 120, 60 + rnd() * 130, 0.5 + rnd() * 1.4);
  }
  g.globalAlpha = 1;
  const [set, name] = style.cells;
  const frame = cell(set, name) ?? legacyFrame('player', PLAYER_FRAME.straight);
  // 胸から上が帯に収まるように、足元を画面の下へはみ出させる
  if (frame) drawFrame(g, frame, 78 + (1 - k) * -90 + t * 0.7, mid + 118, { sx: 2.35, sy: 2.35 });
  g.restore();

  const size = { rush: 23, ultimate: 20, awaken: 27 }[kind];
  g.save();
  g.globalAlpha = k * (1 - out);
  g.font = `900 ${size}px ${JP}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.translate(228 + (1 - k) * 80 - t * 0.4, mid);
  g.rotate(-0.045);
  g.lineWidth = 5;
  g.strokeStyle = '#16000a';
  g.strokeText(style.text, 0, 0);
  g.lineWidth = 1.6;
  g.strokeStyle = style.color;
  g.strokeText(style.text, 0, 0);
  g.fillStyle = '#fff';
  g.fillText(style.text, 0, 0);
  g.restore();
}
